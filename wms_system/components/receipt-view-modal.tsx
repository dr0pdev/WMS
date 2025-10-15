"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";

type ReceiptViewModalProps = {
  open: boolean;
  onClose: () => void;
  receiptId: number | null;
};

type Header = {
  receipt_id: number;
  created_at: string;
  po_number: string | null;
  po_type: string | null;
  project_code: string | null;
  igp_number: string | null;
  notes: string | null;
  vendor_name: string | null;
};

type Line = {
  receipt_line_id: number;
  part_number: string | null;
  quantity: number | null;
  description: string | null;
};

export function ReceiptViewModal({ open, onClose, receiptId }: ReceiptViewModalProps) {
  const [header, setHeader] = useState<Header | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !receiptId) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();
        const [{ data: hdr, error: hdrErr }, { data: ln, error: lnErr }] = await Promise.all([
          supabase
            .from("ReceiptHeaders")
            .select(`receipt_id, created_at, po_number, po_type, project_code, igp_number, notes, Vendors:Vendors ( vendor_name )`)
            .eq("receipt_id", receiptId)
            .limit(1)
            .maybeSingle(),
          supabase
            .from("ReceiptLines")
            .select(`receipt_line_id, part_number, quantity, items:items!part_number ( description )`)
            .eq("receipt_id", receiptId)
            .order("receipt_line_id", { ascending: true }),
        ]);
        if (hdrErr) throw hdrErr;
        if (lnErr) throw lnErr;
        if (!cancelled) {
          const h = hdr as any;
          setHeader(h ? {
            receipt_id: h.receipt_id,
            created_at: h.created_at,
            po_number: h.po_number ?? null,
            po_type: h.po_type ?? null,
            project_code: h.project_code ?? null,
            igp_number: h.igp_number ?? null,
            notes: h.notes ?? null,
            vendor_name: h?.Vendors?.vendor_name ?? null,
          } : null);
          const rows = (ln as any[] | null) ?? [];
          setLines(rows.map(r => ({
            receipt_line_id: r.receipt_line_id,
            part_number: r.part_number ?? null,
            quantity: r.quantity ?? null,
            description: r.items?.description ?? null,
          })));
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Failed to load receipt");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, receiptId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Receipt {receiptId ? `#${receiptId}` : ""}</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>
            )}
            {loading ? (
              <div className="py-6 text-sm text-muted-foreground">Loading receipt...</div>
            ) : header ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-muted-foreground">Date</div>
                    <div>{new Date(header.created_at).toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">PO Number</div>
                    <div>{header.po_number || "—"}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">PO Type</div>
                    <div>{header.po_type || "—"}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Project</div>
                    <div>{header.project_code || "—"}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Vendor</div>
                    <div>{header.vendor_name || "—"}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">IGP Number</div>
                    <div>{header.igp_number || "—"}</div>
                  </div>
                </div>
                {header.notes && (
                  <div className="text-sm">
                    <div className="text-muted-foreground">Notes</div>
                    <div className="whitespace-pre-wrap">{header.notes}</div>
                  </div>
                )}
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Part Number</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="text-right">Quantity</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.length ? (
                        lines.map((ln) => (
                          <TableRow key={ln.receipt_line_id}>
                            <TableCell className="font-medium">{ln.part_number || ""}</TableCell>
                            <TableCell>{ln.description || ""}</TableCell>
                            <TableCell className="text-right">{ln.quantity ?? ""}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">
                            No items on this receipt.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : (
              <div className="py-6 text-sm text-muted-foreground">Receipt not found.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default ReceiptViewModal;


