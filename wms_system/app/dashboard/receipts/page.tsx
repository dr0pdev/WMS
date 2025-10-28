"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Plus, ArrowUpDown, Printer } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { ReceiptViewModal } from "@/components/receipt-view-modal";
import { AddReceiptModal } from "@/components/add-receipt-modal";
import { printReceipt } from "@/components/receipt-print-modal";

type ReceiptHeaderRow = {
  receipt_id: number;
  created_at: string;
  po_number: string | null;
  po_type: string | null;
  project_code: string | null;
  vendor_name: string | null;
  igp_number: string | null;
  notes: string | null;
};

export default function ReceiptsPage() {
  const [receipts, setReceipts] = useState<ReceiptHeaderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortField, setSortField] = useState<"created_at" | "po_number" | "po_type" | "project_code" | "vendor_name">("created_at");
  const [sortAsc, setSortAsc] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewId, setViewId] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const handlePrint = (receiptId: number) => {
    printReceipt(receiptId);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();
        let query = supabase
          .from("receipt_headers")
          .select(`
            receipt_id,
            created_at,
            po_number,
            po_type,
            project_code,
            igp_number,
            notes,
            vendors:vendors (
              vendor_name
            )
          `);

        if (sortField === "vendor_name") {
          // Order by vendor name via foreign table
          query = query.order("vendor_name", { ascending: sortAsc, foreignTable: "vendors" });
        } else {
          query = query.order(sortField, { ascending: sortAsc });
        }

        const { data, error } = await query;
        if (error) throw error;
        if (!cancelled) {
          const rows = ((data as unknown) as Array<{
            receipt_id: number;
            created_at: string;
            po_number: string | null;
            po_type: string | null;
            project_code: string | null;
            igp_number: string | null;
            notes: string | null;
            vendors?: { vendor_name: string };
          }> | null) ?? [];
          const mapped: ReceiptHeaderRow[] = rows.map((r) => ({
            receipt_id: r.receipt_id,
            created_at: r.created_at,
            po_number: r.po_number ?? null,
            po_type: r.po_type ?? null,
            project_code: r.project_code ?? null,
            vendor_name: r.vendors?.vendor_name ?? null,
            igp_number: r.igp_number ?? null,
            notes: r.notes ?? null,
          }));
          setReceipts(mapped);
        }
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load receipts");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [sortField, sortAsc]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Receipts</h1>
          <p className="text-muted-foreground">
            Record and manage incoming inventory
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            New Receipt
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Receipt Management</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="view" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="view">View Receipts</TabsTrigger>
              <TabsTrigger value="manage">Manage Receipts</TabsTrigger>
            </TabsList>

            <TabsContent value="view" className="mt-6">
              <div className="flex items-center justify-end gap-2 mb-3">
                <select
                  className="h-8 rounded border border-input bg-background px-2 text-sm"
                  value={sortField}
                  onChange={(e) => setSortField(e.target.value as "created_at" | "po_number" | "po_type" | "project_code" | "vendor_name")}
                >
                  <option value="created_at">Date</option>
                  <option value="po_number">PO Number</option>
                  <option value="po_type">PO Type</option>
                  <option value="project_code">Project</option>
                  <option value="vendor_name">Vendor</option>
                </select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSortAsc((v) => !v)}
                  title={sortAsc ? "Ascending" : "Descending"}
                >
                  <ArrowUpDown className="h-4 w-4" />
                </Button>
              </div>
              {error ? (
                <div className="rounded-md border p-4 text-sm text-red-600 border-red-200 bg-red-50">{error}</div>
              ) : loading ? (
                <div className="py-8 text-sm text-muted-foreground text-center">Loading receipts...</div>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Receipt ID</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>PO Number</TableHead>
                        <TableHead>PO Type</TableHead>
                        <TableHead>Project</TableHead>
                        <TableHead>Vendor</TableHead>
                        <TableHead>IGP Number</TableHead>
                        <TableHead>Notes</TableHead>
                        <TableHead className="w-[50px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {receipts.length ? (
                        receipts.map((r) => (
                          <TableRow key={r.receipt_id} className="cursor-pointer" onClick={() => { setViewId(r.receipt_id); setViewOpen(true); }}>
                            <TableCell className="font-medium">{r.receipt_id}</TableCell>
                            <TableCell>{new Date(r.created_at).toLocaleString()}</TableCell>
                            <TableCell>{r.po_number}</TableCell>
                            <TableCell>{r.po_type || ""}</TableCell>
                            <TableCell>{r.project_code || ""}</TableCell>
                            <TableCell>{r.vendor_name || ""}</TableCell>
                            <TableCell>{r.igp_number || ""}</TableCell>
                            <TableCell className="max-w-[240px] truncate" title={r.notes || ""}>{r.notes || ""}</TableCell>
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              <Button 
                                variant="outline" 
                                size="icon" 
                                className="h-8 w-8" 
                                title="Print"
                                onClick={() => handlePrint(r.receipt_id)}
                              >
                                <Printer className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={9} className="h-24 text-center text-sm text-muted-foreground">
                            No receipts found.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="manage" className="mt-6">
              <div className="rounded-md border p-4 text-sm text-muted-foreground">
                Receipt creation and editing tools will appear here.
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <ReceiptViewModal open={viewOpen} onClose={() => setViewOpen(false)} receiptId={viewId} />
      <AddReceiptModal open={addOpen} onClose={() => setAddOpen(false)} onReceiptAdded={() => {
        // reload list
        // trigger effect by flipping sort state quickly
        setSortAsc((v) => !v);
        setTimeout(() => setSortAsc((v) => !v), 0);
      }} />
    </div>
  );
}

