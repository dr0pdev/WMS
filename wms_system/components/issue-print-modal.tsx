"use client";

import { createClient } from "@/lib/supabase/client";

type IssuePrintData = {
  header: {
    issue_id: number;
    issue_date: string;
    project_code: string | null;
    ogp_number: string | null;
    dc_number: string | null;
    so_number: string | null;
    notes: string | null;
    projects?: {
      project_name: string;
    } | null;
  };
  lines: Array<{
    issue_line_id: number;
    item_id: number;
    part_number: string;
    quantity: number;
    description: string | null;
    uom: string | null;
    serials: Array<{
      serial_id: number;
      serial_number: string;
    }>;
    igp_numbers: string[];
  }>;
};

export async function printIssue(issueId: number) {
  try {
    const supabase = await createClient();
    
    // Fetch issue header with project details
    const { data: headerData, error: headerError } = await supabase
      .from("issues_headers")
      .select(`
        issue_id,
        issue_date,
        project_code,
        ogp_number,
        dc_number,
        so_number,
        notes,
        projects!project_code (
          project_name
        )
      `)
      .eq("issue_id", issueId)
      .single();

    if (headerError) throw headerError;

    // Fetch issue lines with item details
    const { data: linesData, error: linesError } = await supabase
      .from("issues_lines")
      .select(`
        issue_line_id,
        item_id,
        quantity,
        items!item_id (
          part_number,
          description,
          uom
        )
      `)
      .eq("issue_id", issueId)
      .order("issue_line_id", { ascending: true });

    if (linesError) throw linesError;

    // Fetch serial numbers for each line
    const lineIds = (linesData || []).map((line: { issue_line_id: number }) => line.issue_line_id);
    let serialsData: Array<{ issue_line_id: number; item_serials: { serial_id: number; serial_number: string } }> = [];
    if (lineIds.length > 0) {
      const { data: serials, error: serialsError } = await supabase
        .from("issue_serials")
        .select(`
          issue_line_id,
          item_serials!inner (
            serial_id,
            serial_number
          )
        `)
        .in("issue_line_id", lineIds);
      
      if (serialsError) throw serialsError;
      serialsData = (serials as unknown as Array<{ issue_line_id: number; item_serials: { serial_id: number; serial_number: string } }>) || [];
    }

    // Group serials by issue_line_id
    const serialsByLineId: Record<number, Array<{ serial_id: number; serial_number: string }>> = {};
    serialsData.forEach((serial) => {
      if (!serialsByLineId[serial.issue_line_id]) {
        serialsByLineId[serial.issue_line_id] = [];
      }
      serialsByLineId[serial.issue_line_id].push({
        serial_id: serial.item_serials.serial_id,
        serial_number: serial.item_serials.serial_number,
      });
    });

    // Fetch IGP numbers based on item_id and project_code
    // For each issue line, find receipts that contain this item for this project
    const issueProjectCode = headerData?.project_code ? Number(headerData.project_code) : null;
    const itemIds = Array.from(new Set((linesData || []).map((line: { item_id: number }) => line.item_id)));
    
    const igpNumbersByLineId: Record<number, Set<string>> = {};
    
    if (itemIds.length > 0 && issueProjectCode !== null) {
      // Fetch receipt lines that contain these items
      const { data: receiptLines, error: receiptLinesError } = await supabase
        .from("receipt_lines")
        .select("receipt_id, item_id")
        .in("item_id", itemIds);
      
      if (receiptLinesError) throw receiptLinesError;
      
      // Get unique receipt IDs
      const receiptIds = Array.from(new Set(
        ((receiptLines as Array<{ receipt_id: number; item_id: number }>) || [])
          .map(rl => rl.receipt_id)
      ));
      
      if (receiptIds.length > 0) {
        // Fetch receipt headers with project_code and igp_number
        const { data: receipts, error: receiptsError } = await supabase
          .from("receipt_headers")
          .select("receipt_id, igp_number, project_code")
          .in("receipt_id", receiptIds)
          .eq("project_code", issueProjectCode);
        
        if (receiptsError) throw receiptsError;
        
        // Create mapping: receipt_id -> igp_number (only for matching project_code)
        const receiptIdToIgp: Record<number, string> = {};
        ((receipts as Array<{ receipt_id: number; igp_number: string | null; project_code: number | null }>) || [])
          .filter(r => r.igp_number && r.project_code === issueProjectCode)
          .forEach(r => {
            receiptIdToIgp[r.receipt_id] = r.igp_number!;
          });
        
        // Map item_id to receipt_ids that contain it
        const itemIdToReceiptIds: Record<number, number[]> = {};
        ((receiptLines as Array<{ receipt_id: number; item_id: number }>) || []).forEach(rl => {
          if (!itemIdToReceiptIds[rl.item_id]) {
            itemIdToReceiptIds[rl.item_id] = [];
          }
          itemIdToReceiptIds[rl.item_id].push(rl.receipt_id);
        });
        
        // For each issue line, collect IGP numbers from receipts that contain its item_id
        ((linesData as unknown) as Array<{ issue_line_id: number; item_id: number }> || []).forEach((line) => {
          const receiptIdsForItem = itemIdToReceiptIds[line.item_id] || [];
          receiptIdsForItem.forEach(receiptId => {
            if (receiptIdToIgp[receiptId]) {
              if (!igpNumbersByLineId[line.issue_line_id]) {
                igpNumbersByLineId[line.issue_line_id] = new Set();
              }
              igpNumbersByLineId[line.issue_line_id].add(receiptIdToIgp[receiptId]);
            }
          });
        });
      }
    }

    const lines = ((linesData as unknown) as Array<{ issue_line_id: number; item_id: number; quantity: number; items?: { part_number: string; description: string; uom: string } }> || []).map((line) => ({
      issue_line_id: line.issue_line_id,
      item_id: line.item_id,
      part_number: line.items?.part_number || "",
      quantity: line.quantity,
      description: line.items?.description || null,
      uom: line.items?.uom || null,
      serials: serialsByLineId[line.issue_line_id] || [],
      igp_numbers: Array.from(igpNumbersByLineId[line.issue_line_id] || []),
    }));

    const printContent: IssuePrintData = {
      header: (headerData as unknown) as IssuePrintData['header'],
      lines: lines,
    };

    // Open print tab
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Unable to open print tab - popup may be blocked');
      return;
    }

    const printHTML = generatePrintHTML(printContent);
    printWindow.document.write(printHTML);
    printWindow.document.close();
    
    // Wait for content to load before printing
    // Use a flag to prevent multiple print dialogs
    let printTriggered = false;
    const triggerPrint = () => {
      if (printTriggered) return;
      printTriggered = true;
      printWindow.focus();
      printWindow.print();
      // Tab stays open - user can close it manually
    };
    
    // Try onload first, with fallback timeout
    printWindow.onload = () => {
      setTimeout(triggerPrint, 100);
    };
    // Fallback timeout in case onload doesn't fire
    setTimeout(triggerPrint, 500);
  } catch (e: unknown) {
    console.error("Print error:", e);
    alert("Failed to load issue data for printing");
  }
}

function generatePrintHTML(printContent: IssuePrintData): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Issue #${printContent.header.issue_id}</title>
        <style>
          body { 
            font-family: Arial, sans-serif; 
            margin: 0; 
            padding: 20px; 
            font-size: 12px;
            line-height: 1.4;
          }
          .header { 
            margin-bottom: 20px;
            padding-bottom: 10px;
            width: 100%;
            position: relative;
          }
          .header-top-row {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 10px;
          }
          .company-info {
            flex: 0 0 50%;
          }
          .company-logo {
            margin-bottom: 5px;
          }
          .company-logo img {
            max-height: 60px;
            width: auto;
            object-fit: contain;
          }
          .company-name-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 8px;
            width: 100%;
            position: relative;
            padding-right: 0;
          }
          .company-name {
            font-size: 14px;
            font-weight: bold;
          }
          .company-address {
            font-size: 11px;
            line-height: 1.4;
            margin-bottom: 5px;
          }
          .company-contact {
            font-size: 11px;
          }
          .document-title {
            text-align: center;
            width: 100%;
            margin-top: 10px;
          }
          .document-title h1 {
            font-size: 18px;
            font-weight: bold;
            margin: 0;
            text-decoration: underline;
            text-align: center;
          }
          .recipient-info {
            position: absolute;
            right: 0;
            text-align: right;
            white-space: nowrap;
          }
          .recipient-name {
            font-weight: bold;
            font-size: 14px;
          }
          .dc-number-display {
            font-size: 11px;
            margin-top: 4px;
          }
          .challan-details {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 15px;
            margin: 15px 0;
            padding: 10px 0;
            border-top: 1px solid #000;
            border-bottom: 1px solid #000;
            font-size: 12px;
          }
          .challan-details div {
            display: flex;
            flex-direction: row;
            justify-content: space-between;
            align-items: center;
          }
          .challan-details label {
            font-weight: bold;
            margin-right: 5px;
          }
          .challan-details span {
            flex: 1;
            text-align: right;
          }
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin: 20px 0;
            font-size: 11px;
          }
          th, td { 
            border: 1px solid #000; 
            padding: 6px 4px; 
            text-align: left; 
            vertical-align: top;
          }
          th { 
            background-color: #f0f0f0; 
            font-weight: bold; 
            text-align: center;
          }
          .s-no { width: 40px; text-align: center; }
          .noun { width: 200px; }
          .part-no { width: 120px; }
          .serial-no { width: 150px; }
          .uom { width: 60px; text-align: center; }
          .qty { width: 60px; text-align: center; }
          .signatures {
            display: flex;
            justify-content: space-between;
            margin-top: 40px;
            padding-top: 20px;
          }
          .signature-box {
            width: 200px;
            text-align: center;
          }
          .signature-box h4 {
            margin: 0 0 40px 0;
            font-size: 12px;
            font-weight: bold;
            border-bottom: 1px solid #000;
            padding-bottom: 5px;
          }
          .signature-line {
            height: 40px;
            border-bottom: 1px solid #000;
            margin-bottom: 5px;
          }
          @media print {
            body { margin: 0; padding: 15px; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="header-top-row">
            <div class="company-info">
              <div class="company-logo">
                <img src="/cns_logo.png" alt="CNS Logo" />
              </div>
              <div class="company-address">
                70-A, XX Commercial Area, Phase III,<br>
                Defence Housing Authority Lahore- Pakistan.
              </div>
              <div class="company-contact">
                Tel: +92 42 32560257 Fax: +92 42 32560258<br>
                E-mail: Info@cnse.com.pk Web:
              </div>
            </div>
          </div>
          <div class="company-name-row">
            <div class="company-name">CNS ENGINEERING</div>
            <div class="recipient-info">
              <div class="recipient-name">${printContent.header.projects?.project_name || 'N/A'}</div>
            </div>
          </div>
          <div class="document-title">
            <h1 style="text-decoration: underline;">Delivery Challan</h1>
          </div>
        </div>
        
        <div class="challan-details">
          <div>
            <label>Ref:-</label>
            <span>CNS-${String(printContent.header.issue_id).padStart(9, '0')}</span>
          </div>
          <div>
            <label>PO#</label>
            <span>${printContent.header.so_number || '—'}</span>
          </div>
          <div>
            <label>Date:-</label>
            <span>${new Date(printContent.header.issue_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/,/g, '')}</span>
          </div>
          <div>
            <label>DC#</label>
            <span>${printContent.header.dc_number || '—'}</span>
          </div>
        </div>
        
        ${printContent.header.notes ? `
        <div class="notes-section" style="margin: 20px 0; padding: 10px; border: 1px solid #ccc; background-color: #f9f9f9;">
          <h4 style="margin: 0 0 10px 0; font-size: 14px; font-weight: bold;">Notes:</h4>
          <p style="margin: 0; font-size: 12px; line-height: 1.4;">${printContent.header.notes}</p>
        </div>
        ` : ''}
        
        <table>
            <thead>
            <tr>
              <th class="s-no">#</th>
              <th class="noun">Item Description</th>
              <th class="part-no">Part #</th>
              <th class="serial-no">S/N</th>
              <th class="uom">UoM</th>
              <th class="qty">Qty</th>
            </tr>
          </thead>
          <tbody>
            ${printContent.lines.map((line, index) => `
              <tr>
                <td class="s-no">${index + 1}</td>
                <td class="noun">${line.description || line.part_number}</td>
                <td class="part-no">${line.part_number}</td>
                <td class="serial-no">${line.serials && line.serials.length > 0 && line.serials.some(s => s.serial_number && s.serial_number.trim()) 
                  ? (() => {
                      const validSerials = line.serials.filter(s => s.serial_number && s.serial_number.trim());
                      // If more than 3 serials, show "As per the attached list"
                      if (validSerials.length > 3) {
                        return 'As per the attached list';
                      }
                      return validSerials.map(serial => serial.serial_number).join(', ');
                    })()
                  : '—'}</td>
                <td class="uom">${line.uom || 'Nos'}</td>
                <td class="qty">${line.quantity}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        
        <div class="signatures">
          <div class="signature-box">
            <h4>Approved By</h4>
            <div class="signature-line"></div>
          </div>
          <div class="signature-box">
            <h4>Received By</h4>
            <div class="signature-line"></div>
          </div>
        </div>
        
      </body>
    </html>
  `;
}

const issuePrintModal = { printIssue };
export default issuePrintModal;
