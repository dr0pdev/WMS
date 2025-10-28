"use client";

import { createClient } from "@/lib/supabase/client";

type IssuePrintData = {
  header: {
    issue_id: number;
    issue_date: string;
    project_code: string | null;
    ogp_number: string | null;
    dc_number: string | null;
    notes: string | null;
    projects?: Array<{
      project_name: string;
    }>;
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

    const lines = ((linesData as unknown) as Array<{ issue_line_id: number; item_id: number; quantity: number; items?: { part_number: string; description: string; uom: string } }> || []).map((line) => ({
      issue_line_id: line.issue_line_id,
      item_id: line.item_id,
      part_number: line.items?.part_number || "",
      quantity: line.quantity,
      description: line.items?.description || null,
      uom: line.items?.uom || null,
      serials: serialsByLineId[line.issue_line_id] || [],
    }));

    const printContent: IssuePrintData = {
      header: (headerData as unknown) as IssuePrintData['header'],
      lines: lines,
    };

    // Open print window
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(generatePrintHTML(printContent));
      printWindow.document.close();
      printWindow.print();
    }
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
            display: flex; 
            justify-content: space-between; 
            align-items: flex-start; 
            margin-bottom: 30px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .company-info {
            flex: 1;
          }
          .company-logo {
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 5px;
          }
          .company-name {
            font-size: 14px;
            font-weight: bold;
            margin-bottom: 8px;
          }
          .company-address {
            font-size: 11px;
            line-height: 1.3;
            margin-bottom: 5px;
          }
          .company-contact {
            font-size: 11px;
          }
          .document-title {
            text-align: center;
            flex: 1;
          }
          .document-title h1 {
            font-size: 20px;
            font-weight: bold;
            margin: 0 0 10px 0;
          }
          .recipient-info {
            text-align: center;
            font-size: 14px;
            font-weight: bold;
          }
          .challan-details {
            display: flex;
            gap: 30px;
            margin: 20px 0;
            font-size: 12px;
          }
          .challan-details div {
            display: flex;
            flex-direction: column;
          }
          .challan-details label {
            font-weight: bold;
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
          .serial-no { width: 120px; }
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
          <div class="company-info">
            <div class="company-logo">CNS</div>
            <div class="company-name">CNS ENGINEERING</div>
            <div class="company-address">
              70-A, XX Commercial Area, Phase III,<br>
              Defence Housing Authority Lahore- Pakistan.
            </div>
            <div class="company-contact">
              Tel: +92 42 32560257 Fax: +92 42 32560258<br>
              E-mail: Info@cnse.com.pk Web:
            </div>
          </div>
          <div class="document-title">
            <h1>Delivery Challan</h1>
            <div class="recipient-info">
              ${printContent.header.projects?.[0]?.project_name || 'Project Name'}<br>
              ${printContent.header.project_code || 'Project Code'}
            </div>
          </div>
        </div>
        
        <div class="challan-details">
          <div>
            <label>Date:</label>
            <span>${new Date(printContent.header.issue_date).toLocaleDateString('en-GB')}</span>
          </div>
          <div>
            <label>DC NO:</label>
            <span>${printContent.header.dc_number || '—'}</span>
          </div>
          <div>
            <label>OGP</label>
            <span>${printContent.header.ogp_number || '—'}</span>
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
              <th class="s-no">S/N</th>
              <th class="noun">Description</th>
              <th class="part-no">Part No</th>
              <th class="serial-no">Serial No</th>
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
                <td class="serial-no">${line.serials.length > 0 ? line.serials.map(serial => serial.serial_number).join(', ') : ''}</td>
                <td class="uom">${line.uom || 'Nos'}</td>
                <td class="qty">${line.quantity}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        
        <div class="signatures">
          <div class="signature-box">
            <h4>Prepared by</h4>
            <div class="signature-line"></div>
          </div>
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
