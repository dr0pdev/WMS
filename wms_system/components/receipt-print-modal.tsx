"use client";

import { createClient } from "@/lib/supabase/client";

type ReceiptPrintData = {
  header: {
    receipt_id: number;
    created_at: string;
    po_number: string | null;
    po_type: string | null;
    project_code: string | null;
    vendor_id: string | null;
    igp_number: string | null;
    notes: string | null;
    projects?: {
      project_name: string;
    } | null;
    vendors?: {
      vendor_name: string;
    } | null;
  };
  lines: Array<{
    receipt_line_id: number;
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

export async function printReceipt(receiptId: number) {
  try {
    const supabase = await createClient();
    
    // Fetch receipt header with project and vendor details
    const { data: headerData, error: headerError } = await supabase
      .from("receipt_headers")
      .select(`
        receipt_id,
        created_at,
        po_number,
        po_type,
        project_code,
        vendor_id,
        igp_number,
        notes,
        projects!project_code (
          project_name
        ),
        vendors!vendor_id (
          vendor_name
        )
      `)
      .eq("receipt_id", receiptId)
      .single();

    if (headerError) throw headerError;

    // Fetch receipt lines
    const { data: linesData, error: linesError } = await supabase
      .from("receipt_lines")
      .select("receipt_line_id, item_id, quantity")
      .eq("receipt_id", receiptId)
      .order("receipt_line_id", { ascending: true });

    if (linesError) throw linesError;
    
    if (!linesData || linesData.length === 0) {
      console.warn('No receipt lines found for receipt:', receiptId);
    }

    // Fetch item details separately (more reliable than joins)
    const itemIds = Array.from(new Set((linesData || []).map(line => line.item_id).filter((id): id is number => id !== null)));
    let itemIdToData: Record<number, { part_number: string; description: string | null; uom: string | null }> = {};
    
    if (itemIds.length > 0) {
      const { data: itemsData, error: itemsError } = await supabase
        .from("items")
        .select("id, part_number, description, uom")
        .in("id", itemIds);
      
      if (itemsError) throw itemsError;
      
      itemIdToData = Object.fromEntries(
        ((itemsData as Array<{ id: number; part_number: string; description: string | null; uom: string | null }>) || [])
          .map(it => [it.id, { part_number: it.part_number, description: it.description, uom: it.uom }])
      );
    }

    // Fetch serials for each line
    const serialsPromises = (linesData || []).map(async (line) => {
      const { data: serialsData } = await supabase
        .from("item_serials")
        .select("serial_id, serial_number")
        .eq("item_id", line.item_id)
        .eq("receipt_id", receiptId);

      return {
        ...line,
        serials: serialsData || []
      };
    });

    const linesWithSerials = await Promise.all(serialsPromises);

    const printContent: ReceiptPrintData = {
      header: headerData as unknown as ReceiptPrintData['header'],
      lines: linesWithSerials.map(line => {
        const itemData = line.item_id ? itemIdToData[line.item_id] : null;
        
        return {
          receipt_line_id: line.receipt_line_id,
          item_id: line.item_id,
          part_number: itemData?.part_number || "",
          quantity: line.quantity,
          description: itemData?.description || null,
          uom: itemData?.uom || null,
          serials: line.serials || []
        };
      })
    };

    // Create print window
    const printWindow = window.open('', '_blank', 'width=800,height=600');
    if (!printWindow) {
      throw new Error('Unable to open print window - popup may be blocked');
    }

    const printHTML = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Receipt ${printContent.header.receipt_id}</title>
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
              text-align: right;
              flex: 0 0 200px;
            }
            .document-title h1 {
              font-size: 18px;
              margin: 0 0 10px 0;
              font-weight: bold;
            }
            .recipient-info {
              font-size: 12px;
              line-height: 1.3;
            }
            .challan-details {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 20px;
              margin-bottom: 20px;
              padding: 15px 0;
              border-bottom: 1px solid #000;
            }
            .challan-details div {
              display: flex;
              justify-content: space-between;
              align-items: center;
            }
            .challan-details label {
              font-weight: bold;
              font-size: 12px;
            }
            .challan-details span {
              font-size: 12px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 20px;
            }
            th, td { 
              border: 1px solid #000; 
              padding: 6px 4px; 
              text-align: left; 
              vertical-align: top;
              font-size: 11px;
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
            .serial-list {
              font-size: 12px;
              line-height: 1.2;
            }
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
              <h1>RECEIPT</h1>
              <div class="recipient-info">
                ${printContent.header.projects?.project_name || 'N/A'}<br>
                ${printContent.header.project_code || 'N/A'}
              </div>
            </div>
          </div>
          
          <div class="challan-details">
            <div>
              <label>Date:</label>
              <span>${new Date(printContent.header.created_at).toLocaleDateString('en-GB')}</span>
            </div>
            <div>
              <label>PO Number:</label>
              <span>${printContent.header.po_number || '—'}</span>
            </div>
            <div>
              <label>PO Type:</label>
              <span>${printContent.header.po_type || '—'}</span>
            </div>
            <div>
              <label>Project:</label>
              <span>${printContent.header.projects?.project_name || printContent.header.project_code || '—'}</span>
            </div>
            <div>
              <label>Vendor:</label>
              <span>${printContent.header.vendors?.vendor_name || printContent.header.vendor_id || '—'}</span>
            </div>
            <div>
              <label>IGP Number:</label>
              <span>${printContent.header.igp_number || '—'}</span>
            </div>
          </div>
          
          ${printContent.header.notes ? `
          <div style="margin: 20px 0; padding: 10px; background-color: #f5f5f5; border-radius: 4px;">
            <strong>Notes:</strong><br>
            <span style="white-space: pre-wrap;">${printContent.header.notes}</span>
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
              ${printContent.lines.length > 0 
                ? printContent.lines.map((line, index) => `
                  <tr>
                    <td class="s-no">${index + 1}</td>
                    <td class="noun">${line.description || line.part_number || '—'}</td>
                    <td class="part-no">${line.part_number || '—'}</td>
                    <td class="serial-no serial-list">
                      ${line.serials && line.serials.length > 0 
                        ? line.serials.map(s => s.serial_number).join('<br>')
                        : '—'
                      }
                    </td>
                    <td class="uom">${line.uom || 'Nos'}</td>
                    <td class="qty">${line.quantity || 0}</td>
                  </tr>
                `).join('')
                : `<tr><td colspan="6" style="text-align: center; padding: 20px;">No items found on this receipt.</td></tr>`
              }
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

    printWindow.document.write(printHTML);
    printWindow.document.close();
    
    // Wait for content to load before printing
    printWindow.onload = () => {
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
        // Don't close immediately, let user see the print preview
        setTimeout(() => {
          printWindow.close();
        }, 2000);
      }, 100);
    };

  } catch (error) {
    console.error('Error printing receipt:', error);
    alert('Failed to print receipt: ' + (error instanceof Error ? error.message : 'Unknown error'));
  }
}