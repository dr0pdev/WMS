"use client";

import { createClient } from "@/lib/supabase/client";

type VendorItemsPrintData = {
  vendor: {
    vendor_id: number;
    vendor_name: string;
  };
  items: Array<{
    receipt_line_id: number;
    part_number: string;
    description: string;
    quantity: number;
    po_number: string | null;
    igp_number: string | null;
  }>;
};

export async function printVendorItems(vendorId: number) {
  try {
    const supabase = await createClient();

    // Fetch vendor details
    const { data: vendorData, error: vendorError } = await supabase
      .from("vendors")
      .select("vendor_id, vendor_name")
      .eq("vendor_id", vendorId)
      .single();

    if (vendorError) throw vendorError;
    if (!vendorData) throw new Error("Vendor not found");

    // Fetch receipt headers for this vendor
    const { data: receipts, error: receiptsError } = await supabase
      .from("receipt_headers")
      .select("receipt_id, igp_number, po_number")
      .eq("vendor_id", vendorId)
      .order("created_at", { ascending: false });

    if (receiptsError) throw receiptsError;

    if (!receipts || receipts.length === 0) {
      alert("No receipts found for this vendor");
      return;
    }

    const receiptIds = receipts.map(r => r.receipt_id);
    const receiptIdToIgp: Record<number, string | null> = Object.fromEntries(
      receipts.map(r => [r.receipt_id, r.igp_number])
    );
    const receiptIdToPo: Record<number, string | null> = Object.fromEntries(
      receipts.map(r => [r.receipt_id, r.po_number])
    );

    // Fetch receipt lines for these receipts
    const { data: receiptLines, error: linesError } = await supabase
      .from("receipt_lines")
      .select("receipt_line_id, receipt_id, item_id, quantity")
      .in("receipt_id", receiptIds)
      .order("receipt_id", { ascending: false });

    if (linesError) throw linesError;

    if (!receiptLines || receiptLines.length === 0) {
      alert("No items found for this vendor");
      return;
    }

    // Get unique item IDs
    const itemIds = Array.from(new Set(receiptLines.map(rl => rl.item_id).filter((id): id is number => id !== null)));
    
    if (itemIds.length === 0) {
      alert("No items found for this vendor");
      return;
    }

    // Fetch item details
    const { data: items, error: itemsError } = await supabase
      .from("items")
      .select("id, part_number, description")
      .in("id", itemIds);

    if (itemsError) throw itemsError;

    const itemIdToData: Record<number, { part_number: string; description: string }> = Object.fromEntries(
      (items || []).map(item => [item.id, { part_number: item.part_number, description: item.description }])
    );

    // Combine data
    const vendorItems: VendorItemsPrintData['items'] = receiptLines
      .map(rl => {
        const itemData = itemIdToData[rl.item_id];
        if (!itemData) return null;
        return {
          receipt_line_id: rl.receipt_line_id,
          part_number: itemData.part_number,
          description: itemData.description,
          quantity: rl.quantity,
          po_number: receiptIdToPo[rl.receipt_id] || null,
          igp_number: receiptIdToIgp[rl.receipt_id] || null,
        };
      })
      .filter((item): item is VendorItemsPrintData['items'][0] => item !== null);

    const printContent: VendorItemsPrintData = {
      vendor: vendorData,
      items: vendorItems,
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

  } catch (error) {
    console.error('Error printing vendor items:', error);
    alert('Failed to print vendor items: ' + (error instanceof Error ? error.message : 'Unknown error'));
  }
}

function generatePrintHTML(data: VendorItemsPrintData): string {
  const currentDate = new Date().toLocaleDateString();
  
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Vendor Items - ${data.vendor.vendor_name}</title>
        <style>
          @media print {
            @page {
              margin: 1cm;
              size: A4;
            }
            body {
              margin: 0;
              padding: 0;
            }
            .no-print {
              display: none;
            }
          }
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          body {
            font-family: Arial, sans-serif;
            padding: 20px;
            color: #000;
            background: #fff;
          }
          .header {
            text-align: center;
            margin-bottom: 30px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .header h1 {
            font-size: 24px;
            margin-bottom: 10px;
            font-weight: bold;
          }
          .header .subtitle {
            font-size: 14px;
            color: #666;
          }
          .vendor-info {
            margin-bottom: 25px;
            padding: 15px;
            background: #f5f5f5;
            border-radius: 5px;
          }
          .vendor-info h2 {
            font-size: 18px;
            margin-bottom: 10px;
            font-weight: bold;
          }
          .vendor-info p {
            margin: 5px 0;
            font-size: 14px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
            font-size: 12px;
          }
          thead {
            background: #333;
            color: #fff;
          }
          th {
            padding: 10px;
            text-align: left;
            font-weight: bold;
            border: 1px solid #000;
          }
          td {
            padding: 8px 10px;
            border: 1px solid #000;
          }
          tbody tr:nth-child(even) {
            background: #f9f9f9;
          }
          .text-right {
            text-align: right;
          }
          .text-center {
            text-align: center;
          }
          .footer {
            margin-top: 30px;
            padding-top: 15px;
            border-top: 1px solid #ccc;
            font-size: 12px;
            color: #666;
            text-align: center;
          }
          .s-no {
            width: 5%;
            text-align: center;
          }
          .part-no {
            width: 15%;
          }
          .description {
            width: 30%;
          }
          .quantity {
            width: 10%;
            text-align: right;
          }
          .po-number {
            width: 15%;
          }
          .igp-number {
            width: 15%;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Vendor Items Report</h1>
          <div class="subtitle">Generated on ${currentDate}</div>
        </div>

        <div class="vendor-info">
          <h2>Vendor Information</h2>
          <p><strong>Vendor ID:</strong> ${data.vendor.vendor_id}</p>
          <p><strong>Vendor Name:</strong> ${data.vendor.vendor_name}</p>
        </div>

        <table>
          <thead>
            <tr>
              <th class="s-no">S/N</th>
              <th class="part-no">Part Number</th>
              <th class="description">Description</th>
              <th class="quantity">Quantity</th>
              <th class="po-number">PO Number</th>
              <th class="igp-number">IGP Number</th>
            </tr>
          </thead>
          <tbody>
            ${data.items.length > 0 
              ? data.items.map((item, index) => `
                <tr>
                  <td class="s-no">${index + 1}</td>
                  <td class="part-no">${item.part_number || '—'}</td>
                  <td class="description">${item.description || '—'}</td>
                  <td class="quantity">${item.quantity || 0}</td>
                  <td class="po-number">${item.po_number || '—'}</td>
                  <td class="igp-number">${item.igp_number || '—'}</td>
                </tr>
              `).join('')
              : `<tr><td colspan="6" class="text-center" style="padding: 20px;">No items found for this vendor.</td></tr>`
            }
          </tbody>
        </table>

        <div class="footer">
          <p>Total Items: ${data.items.length}</p>
          <p>Total Quantity: ${data.items.reduce((sum, item) => sum + item.quantity, 0)}</p>
        </div>
      </body>
    </html>
  `;
}

