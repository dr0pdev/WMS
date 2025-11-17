"use client";

import { createClient } from "@/lib/supabase/client";

type ItemPrintData = {
  item: {
    id: number;
    part_number: string;
    description: string;
    uom: string;
    quantity: number;
    item_group_name: string | null;
    project_name: string | null;
    project_code: string | null;
    item_location: string | null;
  };
  receipts: Array<{
    receipt_id: number;
    receipt_date: string;
    po_number: string | null;
    igp_number: string | null;
    quantity: number;
    vendor_name: string | null;
  }>;
  issues: Array<{
    issue_id: number;
    issue_date: string;
    ogp_number: string | null;
    dc_number: string | null;
    quantity: number;
    project_name: string | null;
  }>;
};

export async function printItemDetails(itemId: number) {
  try {
    const supabase = await createClient();
    
    // Fetch item details
    const { data: itemData, error: itemError } = await supabase
      .from("items")
      .select(`
        id,
        part_number,
        description,
        uom,
        quantity,
        item_group_id,
        project_code,
        item_location,
        item_groups:item_groups!item_group_id (
          name
        ),
        projects:projects!project_code (
          project_name
        )
      `)
      .eq("id", itemId)
      .single();

    if (itemError) throw itemError;
    if (!itemData) {
      throw new Error("Item not found");
    }

    const item = itemData as {
      id: number;
      part_number: string;
      description: string;
      uom: string;
      quantity: number;
      item_group_id: number | null;
      project_code: string | null;
      item_location: string | null;
      item_groups?: { name: string } | { name: string }[] | null;
      projects?: { project_name: string } | { project_name: string }[] | null;
    };

    const itemGroup = Array.isArray(item.item_groups) ? item.item_groups[0] : item.item_groups;
    const project = Array.isArray(item.projects) ? item.projects[0] : item.projects;

    // Fetch receipt history
    const { data: receiptData, error: receiptError } = await supabase
      .from("receipt_lines")
      .select(`
        receipt_id,
        quantity,
        receipt_headers:receipt_headers!inner (
          created_at,
          po_number,
          igp_number,
          vendors:vendors (
            vendor_name
          )
        )
      `)
      .eq("item_id", itemId)
      .order("receipt_id", { ascending: false });

    if (receiptError) throw receiptError;

    const receipts = (receiptData as ReceiptLineData[]).map((r) => {
      const header = Array.isArray(r.receipt_headers) ? r.receipt_headers[0] : r.receipt_headers;
      const vendor = Array.isArray(header?.vendors) ? header.vendors[0] : header?.vendors;
      return {
        receipt_id: r.receipt_id,
        receipt_date: header?.created_at || "",
        po_number: header?.po_number || null,
        igp_number: header?.igp_number || null,
        quantity: r.quantity || 0,
        vendor_name: vendor?.vendor_name || null,
      };
    });

    // Fetch issue history
    const { data: issueData, error: issueError } = await supabase
      .from("issues_lines")
      .select(`
        issue_id,
        quantity,
        issues_headers:issues_headers!inner (
          issue_date,
          ogp_number,
          dc_number,
          projects:projects (
            project_name
          )
        )
      `)
      .eq("item_id", itemId)
      .order("issue_id", { ascending: false });

    if (issueError) throw issueError;

    const issues = (issueData as IssueLineData[]).map((i) => {
      const header = Array.isArray(i.issues_headers) ? i.issues_headers[0] : i.issues_headers;
      const project = Array.isArray(header?.projects) ? header.projects[0] : header?.projects;
      return {
        issue_id: i.issue_id,
        issue_date: header?.issue_date || "",
        ogp_number: header?.ogp_number || null,
        dc_number: header?.dc_number || null,
        quantity: i.quantity || 0,
        project_name: project?.project_name || null,
      };
    });

    const printContent: ItemPrintData = {
      item: {
        id: item.id,
        part_number: item.part_number,
        description: item.description,
        uom: item.uom,
        quantity: item.quantity,
        item_group_name: itemGroup?.name || null,
        project_name: project?.project_name || null,
        project_code: item.project_code,
        item_location: item.item_location,
      },
      receipts,
      issues,
    };

    // Create print window
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      throw new Error('Unable to open print tab - popup may be blocked');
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

  } catch (error) {
    console.error('Error printing item details:', error);
    alert('Failed to print item details: ' + (error instanceof Error ? error.message : 'Unknown error'));
  }
}

type ReceiptLineData = {
  receipt_id: number;
  quantity: number | null;
  receipt_headers?: {
    created_at: string;
    po_number: string | null;
    igp_number: string | null;
    vendors?: { vendor_name: string } | { vendor_name: string }[] | null;
  } | {
    created_at: string;
    po_number: string | null;
    igp_number: string | null;
    vendors?: { vendor_name: string } | { vendor_name: string }[] | null;
  }[] | null;
};

type IssueLineData = {
  issue_id: number;
  quantity: number | null;
  issues_headers?: {
    issue_date: string;
    ogp_number: string | null;
    dc_number: string | null;
    projects?: { project_name: string } | { project_name: string }[] | null;
  } | {
    issue_date: string;
    ogp_number: string | null;
    dc_number: string | null;
    projects?: { project_name: string } | { project_name: string }[] | null;
  }[] | null;
};

function generatePrintHTML(printContent: ItemPrintData): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Item Details - ${printContent.item.part_number}</title>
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
          .document-title {
            flex: 1;
            text-align: center;
          }
          .document-title h1 {
            font-size: 20px;
            font-weight: bold;
            margin: 0 0 10px 0;
          }
          .item-info {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 15px;
            margin: 20px 0;
            padding: 15px;
            background-color: #f5f5f5;
            border: 1px solid #ddd;
            border-radius: 4px;
          }
          .item-info div {
            display: flex;
            flex-direction: column;
          }
          .item-info label {
            font-weight: bold;
            font-size: 11px;
            color: #666;
            margin-bottom: 4px;
          }
          .item-info span {
            font-size: 12px;
          }
          .section {
            margin: 30px 0;
            page-break-inside: avoid;
          }
          .section-title {
            font-size: 16px;
            font-weight: bold;
            margin-bottom: 15px;
            padding-bottom: 8px;
            border-bottom: 2px solid #000;
          }
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin: 10px 0;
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
          .text-right {
            text-align: right;
          }
          .text-center {
            text-align: center;
          }
          @media print {
            body { margin: 0; padding: 15px; }
            .no-print { display: none; }
            .section {
              page-break-inside: avoid;
            }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="document-title">
            <h1>Item Details Report</h1>
            <div style="font-size: 14px; font-weight: bold;">
              ${printContent.item.part_number}
            </div>
          </div>
        </div>
        
        <div class="item-info">
          <div>
            <label>Part Number</label>
            <span>${printContent.item.part_number}</span>
          </div>
          <div>
            <label>Description</label>
            <span>${printContent.item.description}</span>
          </div>
          <div>
            <label>UOM</label>
            <span>${printContent.item.uom}</span>
          </div>
          <div>
            <label>Current Quantity</label>
            <span style="font-weight: bold; font-size: 14px;">${printContent.item.quantity}</span>
          </div>
          <div>
            <label>Item Group</label>
            <span>${printContent.item.item_group_name || "—"}</span>
          </div>
          <div>
            <label>Project</label>
            <span>${printContent.item.project_name || printContent.item.project_code || "—"}</span>
          </div>
          ${printContent.item.item_location ? `
          <div>
            <label>Location</label>
            <span>${printContent.item.item_location}</span>
          </div>
          ` : ''}
        </div>
        
        <div class="section">
          <div class="section-title">Receipt History (${printContent.receipts.length})</div>
          <table>
            <thead>
              <tr>
                <th style="width: 80px;">Receipt ID</th>
                <th style="width: 100px;">Date</th>
                <th style="width: 120px;">PO Number</th>
                <th style="width: 120px;">IGP Number</th>
                <th>Vendor</th>
                <th style="width: 80px;" class="text-right">Quantity</th>
              </tr>
            </thead>
            <tbody>
              ${printContent.receipts.length > 0 
                ? printContent.receipts.map((receipt) => `
                  <tr>
                    <td class="text-center">#${receipt.receipt_id}</td>
                    <td>${new Date(receipt.receipt_date).toLocaleDateString()}</td>
                    <td>${receipt.po_number || "—"}</td>
                    <td>${receipt.igp_number || "—"}</td>
                    <td>${receipt.vendor_name || "—"}</td>
                    <td class="text-right">${receipt.quantity}</td>
                  </tr>
                `).join('')
                : `<tr><td colspan="6" style="text-align: center; padding: 20px;">No receipt history found.</td></tr>`
              }
            </tbody>
          </table>
        </div>
        
        <div class="section">
          <div class="section-title">Issue History (${printContent.issues.length})</div>
          <table>
            <thead>
              <tr>
                <th style="width: 80px;">Issue ID</th>
                <th style="width: 100px;">Date</th>
                <th style="width: 120px;">OGP Number</th>
                <th style="width: 120px;">DC Number</th>
                <th>Project</th>
                <th style="width: 80px;" class="text-right">Quantity</th>
              </tr>
            </thead>
            <tbody>
              ${printContent.issues.length > 0 
                ? printContent.issues.map((issue) => `
                  <tr>
                    <td class="text-center">#${issue.issue_id}</td>
                    <td>${new Date(issue.issue_date).toLocaleDateString()}</td>
                    <td>${issue.ogp_number || "—"}</td>
                    <td>${issue.dc_number || "—"}</td>
                    <td>${issue.project_name || "—"}</td>
                    <td class="text-right">${issue.quantity}</td>
                  </tr>
                `).join('')
                : `<tr><td colspan="6" style="text-align: center; padding: 20px;">No issue history found.</td></tr>`
              }
            </tbody>
          </table>
        </div>
        
        <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; text-align: center; font-size: 10px; color: #666;">
          Generated: ${new Date().toLocaleString()}
        </div>
        
      </body>
    </html>
  `;
}

