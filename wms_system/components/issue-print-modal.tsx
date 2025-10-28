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
    Projects?: {
      project_name: string;
    };
  };
  lines: Array<{
    issue_line_id: number;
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
      .from("IssuesHeaders")
      .select(`
        issue_id,
        issue_date,
        project_code,
        ogp_number,
        dc_number,
        notes,
        Projects!project_code (
          project_name
        )
      `)
      .eq("issue_id", issueId)
      .single();

    if (headerError) throw headerError;

    // Fetch issue lines with item details
    const { data: linesData, error: linesError } = await supabase
      .from("IssuesLines")
      .select(`
        issue_line_id,
        part_number,
        quantity,
        items!part_number (
          description,
          uom
        )
      `)
      .eq("issue_id", issueId);

    if (linesError) throw linesError;

    // Fetch serials for each line
    const serialsPromises = linesData.map(async (line) => {
      const { data: serialsData } = await supabase
        .from("IssueSerials")
        .select(`
          item_serials!serial_id (
            serial_number
          )
        `)
        .eq("issue_line_id", line.issue_line_id);

      return {
        ...line,
        serials: serialsData?.map(s => ({
          serial_id: s.item_serials.serial_id,
          serial_number: s.item_serials.serial_number
        })) || []
      };
    });

    const linesWithSerials = await Promise.all(serialsPromises);

    const printContent: IssuePrintData = {
      header: headerData,
      lines: linesWithSerials.map(line => ({
        issue_line_id: line.issue_line_id,
        part_number: line.part_number,
        quantity: line.quantity,
        description: line.items?.description || null,
        uom: line.items?.uom || null,
        serials: line.serials
      }))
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
              <h1>Delivery Challan</h1>
              <div class="recipient-info">
                ${printContent.header.Projects?.project_name || 'Project Name'}<br>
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
              ${printContent.lines.map((line, index) => `
                <tr>
                  <td class="s-no">${index + 1}</td>
                  <td class="noun">${line.description || line.part_number}</td>
                  <td class="part-no">${line.part_number}</td>
                  <td class="serial-no serial-list">
                    ${line.serials.length > 0 
                      ? line.serials.map(s => s.serial_number).join('<br>')
                      : ''
                    }
                  </td>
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
    console.error('Error printing issue:', error);
    alert('Failed to print issue: ' + (error instanceof Error ? error.message : 'Unknown error'));
  }
}

export default { printIssue };