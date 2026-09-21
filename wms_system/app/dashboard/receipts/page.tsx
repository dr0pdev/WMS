"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Plus, ArrowUpDown, Printer, Search, RotateCcw, Copy, ShieldCheck } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { ReceiptViewModal } from "@/components/receipt-view-modal";
import { AddReceiptModal } from "@/components/add-receipt-modal";
import { EditReceiptModal } from "@/components/edit-receipt-modal";
import { ValidateReversalModal } from "@/components/validate-reversal-modal";
import { toast } from "sonner";
import { useDebounce } from "@/lib/hooks/useDebounce";
import { fetchAllRows } from "@/lib/utils/fetchAllRows";
import { Pencil } from "lucide-react";

type ReceiptHeaderRow = {
  receipt_id: number;
  created_at: string;
  po_number: string | null;
  po_type: string | null;
  project_code: string | null;
  project_name: string | null;
  vendor_name: string | null;
  igp_number: string | null;
  so_number: string | null;
  notes: string | null;
  reversed: boolean | null;
};

export default function ReceiptsPage() {
  const router = useRouter();
  const [receipts, setReceipts] = useState<ReceiptHeaderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortField, setSortField] = useState<"created_at" | "po_number" | "po_type" | "project_code" | "vendor_name">("created_at");
  const [sortAsc, setSortAsc] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewId, setViewId] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editReceiptId, setEditReceiptId] = useState<number | null>(null);
  const [searchIgp, setSearchIgp] = useState("");
  const [searchProjectName, setSearchProjectName] = useState("");
  const [searchPoNumber, setSearchPoNumber] = useState("");
  const [validateOpen, setValidateOpen] = useState(false);
  const [validateReceiptId, setValidateReceiptId] = useState<number | null>(null);
  const [copyFromReceipt, setCopyFromReceipt] = useState<{
    poNumber?: string;
    poType?: string;
    projectCode?: string;
    vendorId?: string;
    igpNumber?: string;
    soNumber?: string;
    notes?: string;
    lines: Array<{ part_number: string; description: string; uom: string; quantity: number; item_group_id?: string; item_location?: string }>;
  } | null>(null);
  
  // Debounce search inputs
  const debouncedSearchIgp = useDebounce(searchIgp, 300);
  const debouncedSearchProjectName = useDebounce(searchProjectName, 300);
  const debouncedSearchPoNumber = useDebounce(searchPoNumber, 300);

  const handlePrint = useCallback((receiptId: number) => {
    router.push(`/dashboard/print-editor?type=receipt&id=${receiptId}`);
  }, [router]);

  const handleCopyReceipt = useCallback(async (receiptId: number) => {
    try {
      const supabase = await createClient();

      const { data: header, error: headerError } = await supabase
        .from("receipt_headers")
        .select("po_number, po_type, project_code, vendor_id, igp_number, so_number, notes")
        .eq("receipt_id", receiptId)
        .single();

      if (headerError) throw headerError;

      const { data: lines, error: linesError } = await supabase
        .from("receipt_lines")
        .select(`
          quantity,
          items:items (
            part_number,
            description,
            uom,
            item_group_id,
            item_location
          )
        `)
        .eq("receipt_id", receiptId);

      if (linesError) throw linesError;

      const copyLines = (lines || []).map((line: { quantity: number; items: { part_number: string; description: string; uom: string; item_group_id: number | null; item_location: string | null } | { part_number: string; description: string; uom: string; item_group_id: number | null; item_location: string | null }[] | null }) => {
        const item = Array.isArray(line.items) ? line.items[0] : line.items;
        return {
          part_number: item?.part_number || "",
          description: item?.description || "",
          uom: item?.uom || "",
          quantity: line.quantity,
          item_group_id: item?.item_group_id ? String(item.item_group_id) : undefined,
          item_location: item?.item_location || undefined,
        };
      }).filter((line: { part_number: string }) => line.part_number);

      setCopyFromReceipt({
        poNumber: header.po_number || undefined,
        poType: header.po_type || undefined,
        projectCode: header.project_code ? String(header.project_code) : undefined,
        vendorId: header.vendor_id ? String(header.vendor_id) : undefined,
        igpNumber: header.igp_number || undefined,
        soNumber: header.so_number || undefined,
        notes: header.notes ? `Copied from Receipt #${receiptId}: ${header.notes}` : `Copied from Receipt #${receiptId}`,
        lines: copyLines,
      });
      setAddOpen(true);

      toast.success(`Copying items from Receipt #${receiptId}`);
    } catch (error) {
      console.error("Error copying receipt:", error);
      toast.error(error instanceof Error ? error.message : "Failed to copy receipt");
    }
  }, []);

  const handleReverseReceipt = useCallback(async (receiptId: number) => {
    if (!confirm("Are you sure you want to reverse this receipt? This will decrement item quantities and cannot be undone.")) {
      return;
    }

    try {
      const supabase = await createClient();

      const { error: rpcError } = await supabase.rpc('reverse_receipt', {
        p_receipt_id: receiptId,
      });

      if (rpcError) throw rpcError;

      toast.success("Receipt reversed successfully");

      setSortAsc((v) => !v);
      setTimeout(() => setSortAsc((v) => !v), 0);
    } catch (error) {
      console.error("Error reversing receipt:", error);
      toast.error(error instanceof Error ? error.message : "Failed to reverse receipt");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();
        // Load every receipt in batches of 1000 (Supabase's per-request cap).
        // receipt_id is the tiebreaker so batches never repeat or skip rows.
        const data = await fetchAllRows(
          (from, to) => {
            let query = supabase
              .from("receipt_headers")
              .select(`
                receipt_id,
                created_at,
                po_number,
                po_type,
                project_code,
                igp_number,
                so_number,
                notes,
                reversed,
                vendors:vendors (
                  vendor_name
                ),
                projects:projects (
                  project_name
                )
              `);

            if (sortField === "vendor_name") {
              // Order by vendor name via foreign table
              query = query.order("vendor_name", { ascending: sortAsc, foreignTable: "vendors" });
            } else {
              query = query.order(sortField, { ascending: sortAsc });
            }

            return query
              .order("receipt_id", { ascending: sortAsc })
              .range(from, to);
          },
          () => cancelled
        );
        if (!cancelled) {
          const rows = ((data as unknown) as Array<{
            receipt_id: number;
            created_at: string;
            po_number: string | null;
            po_type: string | null;
            project_code: string | null;
            igp_number: string | null;
            so_number: string | null;
            notes: string | null;
            reversed: boolean | null;
            vendors?: { vendor_name: string };
            projects?: { project_name: string } | { project_name: string }[] | null;
          }> | null) ?? [];
          const mapped: ReceiptHeaderRow[] = rows.map((r) => {
            // Handle projects as either single object or array
            const project = Array.isArray(r.projects) ? r.projects[0] : r.projects;
            return {
              receipt_id: r.receipt_id,
              created_at: r.created_at,
              po_number: r.po_number ?? null,
              po_type: r.po_type ?? null,
              project_code: r.project_code ?? null,
              project_name: project?.project_name ?? null,
              vendor_name: r.vendors?.vendor_name ?? null,
              igp_number: r.igp_number ?? null,
              so_number: r.so_number ?? null,
              notes: r.notes ?? null,
              reversed: r.reversed ?? false,
            };
          });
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

  // Filter receipts based on search criteria (using debounced values)
  const filteredReceipts = useMemo(() => {
    return receipts.filter((receipt) => {
      const igpMatch = !debouncedSearchIgp.trim() || 
        (receipt.igp_number && receipt.igp_number.toLowerCase().includes(debouncedSearchIgp.toLowerCase()));
      
      const projectMatch = !debouncedSearchProjectName.trim() || 
        (receipt.project_name && receipt.project_name.toLowerCase().includes(debouncedSearchProjectName.toLowerCase())) ||
        (receipt.project_code && String(receipt.project_code).toLowerCase().includes(debouncedSearchProjectName.toLowerCase()));
      
      const poMatch = !debouncedSearchPoNumber.trim() || 
        (receipt.po_number && receipt.po_number.toLowerCase().includes(debouncedSearchPoNumber.toLowerCase()));
      
      return igpMatch && projectMatch && poMatch;
    });
  }, [receipts, debouncedSearchIgp, debouncedSearchProjectName, debouncedSearchPoNumber]);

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
              {/* Search Filters */}
              <div className="flex flex-wrap items-center gap-3 mb-4 p-4 bg-muted/50 rounded-lg">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by IGP Number..."
                    value={searchIgp}
                    onChange={(e) => setSearchIgp(e.target.value)}
                    className="max-w-xs"
                  />
                </div>
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by Project Name..."
                    value={searchProjectName}
                    onChange={(e) => setSearchProjectName(e.target.value)}
                    className="max-w-xs"
                  />
                </div>
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by PO Number..."
                    value={searchPoNumber}
                    onChange={(e) => setSearchPoNumber(e.target.value)}
                    className="max-w-xs"
                  />
                </div>
                {(searchIgp || searchProjectName || searchPoNumber) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchIgp("");
                      setSearchProjectName("");
                      setSearchPoNumber("");
                    }}
                  >
                    Clear Filters
                  </Button>
                )}
              </div>

              {/* Sort Controls */}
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
                <>
                  {/* Results count */}
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm text-muted-foreground">
                      Showing {filteredReceipts.length} of {receipts.length} receipts
                    </p>
                  </div>

                  <div className="rounded-md border">
                    <div className="max-h-[600px] overflow-auto">
                      <Table>
                        <TableHeader className="sticky top-0 bg-background z-10">
                          <TableRow>
                            <TableHead>Receipt ID</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>PO Number</TableHead>
                            <TableHead>PO Type</TableHead>
                            <TableHead>Project</TableHead>
                            <TableHead>Vendor</TableHead>
                            <TableHead>IGP Number</TableHead>
                            <TableHead>SO Number</TableHead>
                            <TableHead>Notes</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="w-[100px]">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredReceipts.length ? (
                            filteredReceipts.map((r) => (
                              <TableRow key={r.receipt_id} className="cursor-pointer hover:bg-muted/50" onClick={() => { setViewId(r.receipt_id); setViewOpen(true); }}>
                                <TableCell className="font-medium">{r.receipt_id}</TableCell>
                                <TableCell>{new Date(r.created_at).toLocaleString()}</TableCell>
                                <TableCell>{r.po_number}</TableCell>
                                <TableCell>{r.po_type || ""}</TableCell>
                                <TableCell>{r.project_name || r.project_code || ""}</TableCell>
                                <TableCell>{r.vendor_name || ""}</TableCell>
                                <TableCell>{r.igp_number || ""}</TableCell>
                                <TableCell>{r.so_number || ""}</TableCell>
                                <TableCell className="max-w-[240px] truncate" title={r.notes || ""}>{r.notes || ""}</TableCell>
                                <TableCell>
                                  {r.reversed ? (
                                    <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-red-100 text-red-800">
                                      Reversed
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-green-100 text-green-800">
                                      Confirmed
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell onClick={(e) => e.stopPropagation()}>
                                  <div className="flex items-center gap-1">
                                    <Button 
                                      variant="outline" 
                                      size="icon" 
                                      className="h-8 w-8" 
                                      title="Print"
                                      onClick={() => handlePrint(r.receipt_id)}
                                    >
                                      <Printer className="h-4 w-4" />
                                    </Button>
                                    {r.reversed ? (
                                      <>
                                        <Button 
                                          variant="outline" 
                                          size="icon" 
                                          className="h-8 w-8" 
                                          title="Validate Reversal"
                                          onClick={() => {
                                            setValidateReceiptId(r.receipt_id);
                                            setValidateOpen(true);
                                          }}
                                        >
                                          <ShieldCheck className="h-4 w-4" />
                                        </Button>
                                        <Button 
                                          variant="outline" 
                                          size="icon" 
                                          className="h-8 w-8" 
                                          title="Copy to New Receipt"
                                          onClick={() => handleCopyReceipt(r.receipt_id)}
                                        >
                                          <Copy className="h-4 w-4" />
                                        </Button>
                                      </>
                                    ) : (
                                      <>
                                        <Button 
                                          variant="outline" 
                                          size="icon" 
                                          className="h-8 w-8" 
                                          title="Edit Receipt"
                                          onClick={() => {
                                            setEditReceiptId(r.receipt_id);
                                            setEditOpen(true);
                                          }}
                                        >
                                          <Pencil className="h-4 w-4" />
                                        </Button>
                                        <Button 
                                          variant="outline" 
                                          size="icon" 
                                          className="h-8 w-8" 
                                          title="Reverse Receipt"
                                          onClick={() => handleReverseReceipt(r.receipt_id)}
                                        >
                                          <RotateCcw className="h-4 w-4" />
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={11} className="h-24 text-center text-sm text-muted-foreground">
                                {receipts.length === 0 
                                  ? "No receipts found." 
                                  : "No receipts match your search criteria."}
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </>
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
      <AddReceiptModal
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          setCopyFromReceipt(null);
        }}
        onReceiptAdded={() => {
          setSortAsc((v) => !v);
          setTimeout(() => setSortAsc((v) => !v), 0);
          setCopyFromReceipt(null);
        }}
        copyFrom={copyFromReceipt}
      />
      <EditReceiptModal
        open={editOpen}
        onClose={() => {
          setEditOpen(false);
          setEditReceiptId(null);
        }}
        receiptId={editReceiptId}
        onReceiptUpdated={() => {
          // reload list
          setSortAsc((v) => !v);
          setTimeout(() => setSortAsc((v) => !v), 0);
        }}
      />
      <ValidateReversalModal
        open={validateOpen}
        onClose={() => {
          setValidateOpen(false);
          setValidateReceiptId(null);
        }}
        documentType="receipt"
        documentId={validateReceiptId}
      />
    </div>
  );
}

