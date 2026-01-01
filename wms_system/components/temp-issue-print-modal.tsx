"use client";

import { createClient } from "@/lib/supabase/client";

type TempIssuePrintData = {
  header: {
    temp_issue_id: number;
    issue_time: string;
    issued_to: string | null;
    expected_return_date: string | null;
    status: string | null;
    notes: string | null;
    project_code: number | null;
    project_name: string | null;
  };
  lines: Array<{
    temp_issue_line_id: number;
    part_number: string;
    quantity: number;
    returned_quantity: number;
    description: string | null;
    uom: string | null;
  }>;
};

export async function printTempIssue(tempIssueId: number) {
  try {
    const supabase = await createClient();
    
    // Fetch temporary issue header
    const { data: headerData, error: headerError } = await supabase
      .from("temp_issues_headers")
      .select(`
        temp_issue_id,
        issue_time,
        issued_to,
        expected_return_date,
        status,
        notes
      `)
      .eq("temp_issue_id", tempIssueId)
      .single();

    if (headerError) throw headerError;

    // Fetch temporary issue lines
    const { data: linesData, error: linesError } = await supabase
      .from("temp_issues_lines")
      .select(`
        temp_issue_line_id,
        part_number,
        project_code,
        quantity,
        returned_quantity
      `)
      .eq("temp_issue_id", tempIssueId)
      .order("temp_issue_line_id", { ascending: true });

    if (linesError) throw linesError;

    // Get project code from first line (all lines should have same project_code)
    const projectCode = linesData && linesData.length > 0 
      ? (linesData[0] as { project_code: number | null }).project_code 
      : null;
    
    // Fetch project name if project_code exists
    let projectName: string | null = null;
    if (projectCode) {
      const { data: projectData } = await supabase
        .from("projects")
        .select("project_name")
        .eq("project_code", projectCode)
        .maybeSingle();
      projectName = projectData?.project_name || null;
    }

    // Fetch item details for each part_number
    const partNumbers = Array.from(new Set(
      (linesData || []).map((line: { part_number: string }) => line.part_number)
    ));
    const itemDetails: Record<string, { description: string | null; uom: string | null }> = {};
    
    if (partNumbers.length > 0 && projectCode) {
      const { data: itemsData, error: itemsError } = await supabase
        .from("items")
        .select("part_number, description, uom")
        .in("part_number", partNumbers)
        .eq("project_code", projectCode);
      
      if (itemsError) throw itemsError;
      
      (itemsData || []).forEach((item: { part_number: string; description: string | null; uom: string | null }) => {
        itemDetails[item.part_number] = {
          description: item.description,
          uom: item.uom,
        };
      });
    }

    const lines = ((linesData as unknown) as Array<{
      temp_issue_line_id: number;
      part_number: string;
      quantity: number | null;
      returned_quantity: number | null;
    }> || []).map((line) => ({
      temp_issue_line_id: line.temp_issue_line_id,
      part_number: line.part_number,
      quantity: line.quantity ?? 0,
      returned_quantity: line.returned_quantity ?? 0,
      description: itemDetails[line.part_number]?.description || null,
      uom: itemDetails[line.part_number]?.uom || null,
    }));

    const printContent: TempIssuePrintData = {
      header: {
        temp_issue_id: headerData.temp_issue_id,
        issue_time: headerData.issue_time,
        issued_to: headerData.issued_to,
        expected_return_date: headerData.expected_return_date,
        status: headerData.status,
        notes: headerData.notes,
        project_code: projectCode,
        project_name: projectName,
      },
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
    let printTriggered = false;
    const triggerPrint = () => {
      if (printTriggered) return;
      printTriggered = true;
      printWindow.focus();
      printWindow.print();
    };
    
    printWindow.onload = () => {
      setTimeout(triggerPrint, 100);
    };
    setTimeout(triggerPrint, 500);
  } catch (e: unknown) {
    console.error("Print error:", e);
    alert("Failed to load temporary issue data for printing");
  }
}

function generatePrintHTML(printContent: TempIssuePrintData): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Temporary Issue #${printContent.header.temp_issue_id}</title>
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
            margin-bottom: 5px;
          }
          .company-logo img {
            max-height: 60px;
            width: auto;
            object-fit: contain;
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
          .issue-details {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 20px;
            margin: 20px 0;
            font-size: 12px;
          }
          .issue-details div {
            display: flex;
            flex-direction: column;
          }
          .issue-details label {
            font-weight: bold;
            margin-bottom: 5px;
          }
          .issue-details span {
            padding: 5px;
            border-bottom: 1px solid #ccc;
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
          .description { width: 250px; }
          .part-no { width: 120px; }
          .uom { width: 60px; text-align: center; }
          .qty { width: 60px; text-align: center; }
          .signatures {
            display: flex;
            justify-content: space-between;
            margin-top: 60px;
            padding-top: 20px;
          }
          .signature-box {
            width: 250px;
            text-align: center;
          }
          .signature-box h4 {
            margin: 0 0 50px 0;
            font-size: 12px;
            font-weight: bold;
            border-bottom: 1px solid #000;
            padding-bottom: 5px;
          }
          .signature-line {
            height: 50px;
            border-bottom: 1px solid #000;
            margin-bottom: 5px;
          }
          .signature-label {
            font-size: 11px;
            color: #666;
            margin-top: 5px;
          }
          .notes-section {
            margin: 20px 0;
            padding: 10px;
            border: 1px solid #ccc;
            background-color: #f9f9f9;
          }
          .notes-section h4 {
            margin: 0 0 10px 0;
            font-size: 14px;
            font-weight: bold;
          }
          .notes-section p {
            margin: 0;
            font-size: 12px;
            line-height: 1.4;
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
            <div class="company-logo">
              <img src="/cns_logo.png" alt="CNS Logo" />
            </div>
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
            <h1>Temporary Issue</h1>
            <div class="recipient-info">
              ${printContent.header.project_name || printContent.header.project_code || 'N/A'}<br>
              ${printContent.header.project_code ? `Project Code: ${printContent.header.project_code}` : ''}
            </div>
          </div>
        </div>
        
        <div class="issue-details">
          <div>
            <label>Temporary Issue ID:</label>
            <span>#${printContent.header.temp_issue_id}</span>
          </div>
          <div>
            <label>Issue Date:</label>
            <span>${new Date(printContent.header.issue_time).toLocaleDateString('en-GB')} ${new Date(printContent.header.issue_time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <div>
            <label>Issued To:</label>
            <span>${printContent.header.issued_to || '—'}</span>
          </div>
          <div>
            <label>Expected Return Date:</label>
            <span>${printContent.header.expected_return_date ? new Date(printContent.header.expected_return_date).toLocaleDateString('en-GB') : '—'}</span>
          </div>
          <div>
            <label>Status:</label>
            <span>${printContent.header.status || 'ISSUED'}</span>
          </div>
          <div>
            <label>Project:</label>
            <span>${printContent.header.project_name || printContent.header.project_code || '—'}</span>
          </div>
        </div>
        
        ${printContent.header.notes ? `
        <div class="notes-section">
          <h4>Notes:</h4>
          <p>${printContent.header.notes}</p>
        </div>
        ` : ''}
        
        <table>
          <thead>
            <tr>
              <th class="s-no">S/N</th>
              <th class="description">Description</th>
              <th class="part-no">Part Number</th>
              <th class="uom">UoM</th>
              <th class="qty">Quantity</th>
            </tr>
          </thead>
          <tbody>
            ${printContent.lines.map((line, index) => `
              <tr>
                <td class="s-no">${index + 1}</td>
                <td class="description">${line.description || line.part_number}</td>
                <td class="part-no">${line.part_number}</td>
                <td class="uom">${line.uom || 'Nos'}</td>
                <td class="qty">${line.quantity}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        
        <div class="signatures">
          <div class="signature-box">
            <h4>Issued By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Authorized Signature</div>
          </div>
          <div class="signature-box">
            <h4>Received By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Signature & Date</div>
          </div>
        </div>
        
      </body>
    </html>
  `;
}

const tempIssuePrintModal = { printTempIssue };
export default tempIssuePrintModal;

