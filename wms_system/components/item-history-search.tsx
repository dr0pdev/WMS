"use client";

import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/client";
import { Search, X, Package, ArrowRight, Loader2, ArrowLeftRight } from "lucide-react";
import { useDebounce } from "@/lib/hooks/useDebounce";
import { ReceiptViewModal } from "@/components/receipt-view-modal";
import { IssueDetailModal } from "@/components/issue-detail-modal";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";

type ItemHistorySearchProps = {
  open: boolean;
  onClose: () => void;
};

type SearchResult = {
  id: number;
  part_number: string;
  description: string;
  uom: string;
  quantity: number;
  project_code: string | null;
  item_group_name: string | null;
  project_name: string | null;
};

type ReceiptRecord = {
  receipt_id: number;
  receipt_date: string;
  po_number: string | null;
  igp_number: string | null;
  po_type: string | null;
  quantity: number;
  vendor_name: string | null;
  project_code: string | null;
  project_name: string | null;
};

type IssueRecord = {
  issue_id: number;
  issue_date: string;
  ogp_number: string | null;
  dc_number: string | null;
  notes: string | null;
  quantity: number;
  project_code: string | null;
  project_name: string | null;
};

type AdjustmentRecord = {
  audit_id: number;
  changed_at: string;
  old_value: string | null;
  new_value: string | null;
  changed_by: string | null;
  notes: string | null;
};

export function ItemHistorySearch({ open, onClose }: ItemHistorySearchProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebounce(searchQuery, 300);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [selectedPartNumber, setSelectedPartNumber] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [adjustments, setAdjustments] = useState<AdjustmentRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [totalQuantity, setTotalQuantity] = useState(0);
  const [selectedItem, setSelectedItem] = useState<SearchResult | null>(null);

  const [showTransfers, setShowTransfers] = useState(false);

  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [selectedReceiptId, setSelectedReceiptId] = useState<number | null>(null);
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [selectedIssueId, setSelectedIssueId] = useState<number | null>(null);

  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      setSearchResults([]);
      setSelectedPartNumber(null);
      setReceipts([]);
      setIssues([]);
      setAdjustments([]);
      setSelectedItem(null);
      setTotalQuantity(0);
      setShowTransfers(false);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!debouncedQuery.trim() || !open) {
      setSearchResults([]);
      return;
    }

    let cancelled = false;
    (async () => {
      setSearching(true);
      try {
        const supabase = await createClient();
        const query = debouncedQuery.trim();

        const { data, error } = await supabase
          .from("items")
          .select(`
            id,
            part_number,
            description,
            uom,
            quantity,
            project_code,
            item_groups:item_groups!item_group_id ( name ),
            projects:projects!project_code ( project_name )
          `)
          .or(`part_number.ilike.%${query}%,description.ilike.%${query}%`)
          .order("part_number", { ascending: true })
          .limit(50);

        if (error) throw error;
        if (cancelled) return;

        const results: SearchResult[] = (data || []).map((item: Record<string, unknown>) => {
          const ig = Array.isArray(item.item_groups) ? item.item_groups[0] : item.item_groups;
          const proj = Array.isArray(item.projects) ? item.projects[0] : item.projects;
          return {
            id: item.id as number,
            part_number: item.part_number as string,
            description: item.description as string,
            uom: item.uom as string,
            quantity: item.quantity as number,
            project_code: item.project_code as string | null,
            item_group_name: (ig as { name: string } | null)?.name || null,
            project_name: (proj as { project_name: string } | null)?.project_name || null,
          };
        });

        const uniqueMap = new Map<string, SearchResult>();
        for (const r of results) {
          if (!uniqueMap.has(r.part_number)) {
            uniqueMap.set(r.part_number, r);
          } else {
            const existing = uniqueMap.get(r.part_number)!;
            existing.quantity += r.quantity;
          }
        }

        setSearchResults(Array.from(uniqueMap.values()));
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    })();

    return () => { cancelled = true; };
  }, [debouncedQuery, open]);

  const loadHistory = async (partNumber: string, item: SearchResult) => {
    setSelectedPartNumber(partNumber);
    setSelectedItem(item);
    setHistoryLoading(true);
    setReceipts([]);
    setIssues([]);
    setAdjustments([]);
    setShowTransfers(false);

    try {
      const supabase = await createClient();

      const { data: itemsData } = await supabase
        .from("items")
        .select("id, quantity")
        .eq("part_number", partNumber);

      const itemIds = (itemsData || []).map((i: { id: number }) => i.id);
      const total = (itemsData || []).reduce((s: number, i: { quantity: number }) => s + i.quantity, 0);
      setTotalQuantity(total);

      if (itemIds.length === 0) {
        setHistoryLoading(false);
        return;
      }

      const [receiptRes, issueRes, adjustmentRes] = await Promise.all([
        supabase
          .from("receipt_lines")
          .select(`
            receipt_id,
            quantity,
            item_id,
            receipt_headers:receipt_headers!inner (
              created_at,
              po_number,
              igp_number,
              po_type,
              reversed,
              project_code,
              vendors:vendors ( vendor_name ),
              projects:projects!project_code ( project_name )
            )
          `)
          .in("item_id", itemIds)
          .order("receipt_id", { ascending: false }),
        supabase
          .from("issues_lines")
          .select(`
            issue_id,
            quantity,
            item_id,
            issues_headers:issues_headers!inner (
              issue_date,
              ogp_number,
              dc_number,
              notes,
              is_reversed,
              project_code,
              projects:projects ( project_name )
            )
          `)
          .in("item_id", itemIds)
          .order("issue_id", { ascending: false }),
        supabase
          .from("receipt_issue_audit_log")
          .select("audit_id, changed_at, old_value, new_value, changed_by, notes")
          .eq("document_type", "ITEM")
          .eq("field_name", "quantity")
          .in("document_id", itemIds)
          .order("changed_at", { ascending: false }),
      ]);

      if (receiptRes.data) {
        setReceipts(receiptRes.data
          .filter((r: Record<string, unknown>) => {
            const rh = Array.isArray(r.receipt_headers) ? (r.receipt_headers as Record<string, unknown>[])[0] : r.receipt_headers as Record<string, unknown> | null;
            return rh?.reversed !== true;
          })
          .map((r: Record<string, unknown>) => {
            const rh = Array.isArray(r.receipt_headers) ? (r.receipt_headers as Record<string, unknown>[])[0] : r.receipt_headers as Record<string, unknown> | null;
            const vendor = rh ? (Array.isArray(rh.vendors) ? (rh.vendors as { vendor_name: string }[])[0] : rh.vendors as { vendor_name: string } | null) : null;
            const proj = rh ? (Array.isArray(rh.projects) ? (rh.projects as { project_name: string }[])[0] : rh.projects as { project_name: string } | null) : null;
            return {
              receipt_id: r.receipt_id as number,
              receipt_date: (rh?.created_at as string) || "",
              po_number: (rh?.po_number as string) || null,
              igp_number: (rh?.igp_number as string) || null,
              po_type: (rh?.po_type as string) || null,
              quantity: (r.quantity as number) || 0,
              vendor_name: vendor?.vendor_name || null,
              project_code: (rh?.project_code as string) || null,
              project_name: proj?.project_name || null,
            };
          }));
      }

      if (issueRes.data) {
        setIssues(issueRes.data
          .filter((i: Record<string, unknown>) => {
            const ih = Array.isArray(i.issues_headers) ? (i.issues_headers as Record<string, unknown>[])[0] : i.issues_headers as Record<string, unknown> | null;
            return ih?.is_reversed !== true;
          })
          .map((i: Record<string, unknown>) => {
            const ih = Array.isArray(i.issues_headers) ? (i.issues_headers as Record<string, unknown>[])[0] : i.issues_headers as Record<string, unknown> | null;
            const proj = ih ? (Array.isArray(ih.projects) ? (ih.projects as { project_name: string }[])[0] : ih.projects as { project_name: string } | null) : null;
            return {
              issue_id: i.issue_id as number,
              issue_date: (ih?.issue_date as string) || "",
              ogp_number: (ih?.ogp_number as string) || null,
              dc_number: (ih?.dc_number as string) || null,
              notes: (ih?.notes as string) || null,
              quantity: (i.quantity as number) || 0,
              project_code: (ih?.project_code as string) || null,
              project_name: proj?.project_name || null,
            };
          }));
      }

      if (adjustmentRes.data) {
        setAdjustments(adjustmentRes.data as AdjustmentRecord[]);
      }
    } catch {
      // silently fail
    } finally {
      setHistoryLoading(false);
    }
  };

  const filteredReceipts = useMemo(
    () => showTransfers ? receipts : receipts.filter(r => r.po_type !== "TRANSFER"),
    [receipts, showTransfers]
  );

  const filteredIssues = useMemo(
    () => showTransfers ? issues : issues.filter(i => !i.notes?.startsWith("Transfer to Project")),
    [issues, showTransfers]
  );

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        <div className="absolute inset-0 bg-black/50" onClick={onClose} />
        <div className="relative z-10 w-full max-w-5xl max-h-[90vh] overflow-hidden">
          <Card className="flex flex-col max-h-[90vh]">
            <CardHeader className="flex-row items-center justify-between border-b flex-shrink-0">
              <div className="flex items-center gap-2">
                <Search className="h-5 w-5" />
                <CardTitle>Item History Search</CardTitle>
              </div>
              <Button variant="outline" size="sm" onClick={onClose}>
                <X className="h-4 w-4 mr-2" />
                Close
              </Button>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-hidden flex flex-col">
              <div className="p-4 border-b">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by part number or description..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSelectedPartNumber(null);
                    }}
                    className="pl-9"
                    autoFocus
                  />
                </div>
              </div>

              <div className="flex-1 overflow-hidden flex">
                {/* Search Results Panel */}
                <div className={`border-r overflow-y-auto flex-shrink-0 ${selectedPartNumber ? "w-72" : "w-full"}`}>
                  {searching ? (
                    <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Searching...
                    </div>
                  ) : searchResults.length > 0 ? (
                    <div className="divide-y">
                      {searchResults.map((item) => (
                        <button
                          key={item.part_number}
                          className={`w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors ${
                            selectedPartNumber === item.part_number ? "bg-muted" : ""
                          }`}
                          onClick={() => loadHistory(item.part_number, item)}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-sm">{item.part_number}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{item.description}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="secondary" className="text-xs px-1.5 py-0">
                              Qty: {item.quantity}
                            </Badge>
                            {item.item_group_name && (
                              <Badge variant="outline" className="text-xs px-1.5 py-0">
                                {item.item_group_name}
                              </Badge>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : debouncedQuery.trim() ? (
                    <div className="flex flex-col items-center justify-center py-12 text-sm text-muted-foreground">
                      <Package className="h-8 w-8 mb-2 opacity-50" />
                      No items found
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-12 text-sm text-muted-foreground">
                      <Search className="h-8 w-8 mb-2 opacity-50" />
                      Type to search for items
                    </div>
                  )}
                </div>

                {/* History Panel */}
                {selectedPartNumber && (
                  <div className="flex-1 overflow-y-auto p-4">
                    {historyLoading ? (
                      <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        Loading history...
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Item Summary */}
                        <div className="p-3 bg-muted/50 rounded-lg">
                          <div className="flex items-center gap-2 mb-1">
                            <Package className="h-4 w-4" />
                            <span className="font-semibold text-sm">{selectedPartNumber}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">{selectedItem?.description}</p>
                          <div className="flex gap-3 mt-2 text-xs">
                            <span>UOM: <strong>{selectedItem?.uom}</strong></span>
                            <span>Total Qty: <strong>{totalQuantity}</strong></span>
                          </div>
                        </div>

                        <Tabs defaultValue="all">
                          <div className="flex items-center gap-2 flex-wrap">
                            <TabsList>
                              <TabsTrigger value="all">
                                All ({filteredReceipts.length + filteredIssues.length + adjustments.length})
                              </TabsTrigger>
                              <TabsTrigger value="receipts">
                                Receipts ({filteredReceipts.length})
                              </TabsTrigger>
                              <TabsTrigger value="issues">
                                Issues ({filteredIssues.length})
                              </TabsTrigger>
                              <TabsTrigger value="adjustments">
                                Adjustments ({adjustments.length})
                              </TabsTrigger>
                              <TabsTrigger value="timeline">
                                Timeline
                              </TabsTrigger>
                            </TabsList>
                            <Button
                              variant={showTransfers ? "secondary" : "outline"}
                              size="sm"
                              onClick={() => setShowTransfers(v => !v)}
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5 mr-1.5" />
                              {showTransfers ? "Hide Transfers" : "Show Transfers"}
                            </Button>
                          </div>

                          <TabsContent value="all" className="mt-3">
                            <HistoryList
                              receipts={filteredReceipts}
                              issues={filteredIssues}
                              adjustments={adjustments}
                              onReceiptClick={(id) => { setSelectedReceiptId(id); setReceiptModalOpen(true); }}
                              onIssueClick={(id) => { setSelectedIssueId(id); setIssueModalOpen(true); }}
                            />
                          </TabsContent>

                          <TabsContent value="receipts" className="mt-3">
                            <ReceiptTable
                              receipts={filteredReceipts}
                              onReceiptClick={(id) => { setSelectedReceiptId(id); setReceiptModalOpen(true); }}
                            />
                          </TabsContent>

                          <TabsContent value="issues" className="mt-3">
                            <IssueTable
                              issues={filteredIssues}
                              onIssueClick={(id) => { setSelectedIssueId(id); setIssueModalOpen(true); }}
                            />
                          </TabsContent>

                          <TabsContent value="adjustments" className="mt-3">
                            <AdjustmentTable adjustments={adjustments} />
                          </TabsContent>

                          <TabsContent value="timeline" className="mt-3">
                            <QuantityTimeline
                              receipts={filteredReceipts}
                              issues={filteredIssues}
                              currentQuantity={totalQuantity}
                            />
                          </TabsContent>
                        </Tabs>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <ReceiptViewModal
        open={receiptModalOpen}
        onClose={() => { setReceiptModalOpen(false); setSelectedReceiptId(null); }}
        receiptId={selectedReceiptId}
      />
      <IssueDetailModal
        open={issueModalOpen}
        onClose={() => { setIssueModalOpen(false); setSelectedIssueId(null); }}
        issueId={selectedIssueId}
      />
    </>
  );
}

type CombinedEntry = {
  type: "receipt" | "issue" | "adjustment";
  id: number;
  date: string;
  reference: string;
  quantity: number;
  project: string;
  extra: string;
};

function HistoryList({
  receipts,
  issues,
  adjustments,
  onReceiptClick,
  onIssueClick,
}: {
  receipts: ReceiptRecord[];
  issues: IssueRecord[];
  adjustments: AdjustmentRecord[];
  onReceiptClick: (id: number) => void;
  onIssueClick: (id: number) => void;
}) {
  const combined: CombinedEntry[] = [
    ...receipts.map((r) => ({
      type: "receipt" as const,
      id: r.receipt_id,
      date: r.receipt_date,
      reference: r.igp_number || r.po_number || `R-${r.receipt_id}`,
      quantity: r.quantity,
      project: r.project_name || r.project_code || "—",
      extra: r.vendor_name || "—",
    })),
    ...issues.map((i) => ({
      type: "issue" as const,
      id: i.issue_id,
      date: i.issue_date,
      reference: i.ogp_number || i.dc_number || `I-${i.issue_id}`,
      quantity: i.quantity,
      project: i.project_name || i.project_code || "—",
      extra: i.dc_number || "—",
    })),
    ...adjustments.map((a) => {
      const oldQty = Number(a.old_value);
      const newQty = Number(a.new_value);
      const delta = Number.isFinite(oldQty) && Number.isFinite(newQty) ? newQty - oldQty : 0;
      return {
        type: "adjustment" as const,
        id: a.audit_id,
        date: a.changed_at,
        reference: `${a.old_value ?? "—"} → ${a.new_value ?? "—"}`,
        quantity: delta,
        project: "—",
        extra: a.changed_by || "—",
      };
    }),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (combined.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        No transaction history found.
      </div>
    );
  }

  return (
    <div className="rounded-md border max-h-[400px] overflow-y-auto">
      <Table>
        <TableHeader className="sticky top-0 bg-background z-10">
          <TableRow>
            <TableHead>Type</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Reference</TableHead>
            <TableHead>Project</TableHead>
            <TableHead>Vendor / DC</TableHead>
            <TableHead className="text-right">Qty</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {combined.map((entry) => (
            <TableRow
              key={`${entry.type}-${entry.id}`}
              className={entry.type === "adjustment" ? "" : "cursor-pointer hover:bg-muted/50"}
              onClick={() => {
                if (entry.type === "receipt") onReceiptClick(entry.id);
                else if (entry.type === "issue") onIssueClick(entry.id);
              }}
            >
              <TableCell>
                <Badge variant={entry.type === "receipt" ? "default" : entry.type === "issue" ? "secondary" : "outline"}>
                  {entry.type === "receipt" ? "IN" : entry.type === "issue" ? "OUT" : "ADJ"}
                </Badge>
              </TableCell>
              <TableCell className="text-sm">
                {entry.date ? new Date(entry.date).toLocaleDateString() : "—"}
              </TableCell>
              <TableCell className="font-medium text-sm">{entry.reference}</TableCell>
              <TableCell className="text-sm">{entry.project}</TableCell>
              <TableCell className="text-sm">{entry.extra}</TableCell>
              <TableCell
                className={`text-right font-medium text-sm ${
                  entry.type === "receipt"
                    ? "text-green-600"
                    : entry.type === "issue"
                    ? "text-red-600"
                    : entry.quantity >= 0
                    ? "text-green-600"
                    : "text-red-600"
                }`}
              >
                {entry.type === "receipt"
                  ? `+${entry.quantity}`
                  : entry.type === "issue"
                  ? `-${entry.quantity}`
                  : `${entry.quantity >= 0 ? "+" : ""}${entry.quantity}`}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ReceiptTable({ receipts, onReceiptClick }: { receipts: ReceiptRecord[]; onReceiptClick: (id: number) => void }) {
  if (receipts.length === 0) {
    return <div className="py-8 text-center text-sm text-muted-foreground">No receipts found.</div>;
  }

  return (
    <div className="rounded-md border max-h-[400px] overflow-y-auto">
      <Table>
        <TableHeader className="sticky top-0 bg-background z-10">
          <TableRow>
            <TableHead>Receipt #</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>PO Number</TableHead>
            <TableHead>IGP Number</TableHead>
            <TableHead>Vendor</TableHead>
            <TableHead>Project</TableHead>
            <TableHead className="text-right">Qty</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {receipts.map((r) => (
            <TableRow key={r.receipt_id} className="cursor-pointer hover:bg-muted/50" onClick={() => onReceiptClick(r.receipt_id)}>
              <TableCell className="font-medium">#{r.receipt_id}</TableCell>
              <TableCell>{r.receipt_date ? new Date(r.receipt_date).toLocaleDateString() : "—"}</TableCell>
              <TableCell>{r.po_number || "—"}</TableCell>
              <TableCell>{r.igp_number || "—"}</TableCell>
              <TableCell>{r.vendor_name || "—"}</TableCell>
              <TableCell>{r.project_name || r.project_code || "—"}</TableCell>
              <TableCell className="text-right text-green-600 font-medium">+{r.quantity}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

type TimelinePoint = {
  date: string;
  timestamp: number;
  balance: number;
  label: string;
  type: "receipt" | "issue";
  change: number;
};

function QuantityTimeline({
  receipts,
  issues,
  currentQuantity,
}: {
  receipts: ReceiptRecord[];
  issues: IssueRecord[];
  currentQuantity: number;
}) {
  const chartData = useMemo(() => {
    if (receipts.length === 0 && issues.length === 0) return [];

    const events: Array<{
      timestamp: number;
      date: string;
      type: "receipt" | "issue";
      quantity: number;
      label: string;
    }> = [];

    for (const r of receipts) {
      const d = r.receipt_date ? new Date(r.receipt_date) : null;
      if (!d || isNaN(d.getTime())) continue;
      events.push({
        timestamp: d.getTime(),
        date: d.toLocaleDateString(),
        type: "receipt",
        quantity: r.quantity,
        label: r.igp_number || r.po_number || `R-${r.receipt_id}`,
      });
    }

    for (const i of issues) {
      const d = i.issue_date ? new Date(i.issue_date) : null;
      if (!d || isNaN(d.getTime())) continue;
      events.push({
        timestamp: d.getTime(),
        date: d.toLocaleDateString(),
        type: "issue",
        quantity: i.quantity,
        label: i.ogp_number || i.dc_number || `I-${i.issue_id}`,
      });
    }

    events.sort((a, b) => a.timestamp - b.timestamp);

    let totalReceived = 0;
    let totalIssued = 0;
    for (const e of events) {
      if (e.type === "receipt") totalReceived += e.quantity;
      else totalIssued += e.quantity;
    }
    let runningBalance = currentQuantity - totalReceived + totalIssued;

    const points: TimelinePoint[] = [];

    if (events.length > 0) {
      const firstDate = new Date(events[0].timestamp);
      firstDate.setDate(firstDate.getDate() - 1);
      points.push({
        date: firstDate.toLocaleDateString(),
        timestamp: firstDate.getTime(),
        balance: runningBalance,
        label: "Starting",
        type: "receipt",
        change: 0,
      });
    }

    for (const e of events) {
      const change = e.type === "receipt" ? e.quantity : -e.quantity;
      runningBalance += change;
      points.push({
        date: e.date,
        timestamp: e.timestamp,
        balance: runningBalance,
        label: e.label,
        type: e.type,
        change,
      });
    }

    return points;
  }, [receipts, issues, currentQuantity]);

  if (chartData.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        No transaction data available for timeline.
      </div>
    );
  }

  const minBalance = Math.min(...chartData.map((d) => d.balance));
  const maxBalance = Math.max(...chartData.map((d) => d.balance));
  const yMin = Math.min(0, minBalance);
  const yMax = Math.max(maxBalance + 1, 1);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {chartData.length - 1} transaction(s) over{" "}
          {chartData.length >= 2
            ? `${Math.ceil(
                (chartData[chartData.length - 1].timestamp -
                  chartData[0].timestamp) /
                  86400000
              )} days`
            : "—"}
        </span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-green-500" />
            Receipt (IN)
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-red-500" />
            Issue (OUT)
          </span>
        </div>
      </div>
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="balanceGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="hsl(var(--border))"
              opacity={0.5}
            />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              tickLine={false}
              axisLine={{ stroke: "hsl(var(--border))" }}
              interval="preserveStartEnd"
              minTickGap={40}
            />
            <YAxis
              domain={[yMin, yMax]}
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              tickLine={false}
              axisLine={{ stroke: "hsl(var(--border))" }}
              allowDecimals={false}
              width={45}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as TimelinePoint;
                return (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-md text-xs space-y-1">
                    <div className="font-medium">{d.date}</div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted-foreground">Balance</span>
                      <span className="font-mono font-semibold">{d.balance}</span>
                    </div>
                    {d.change !== 0 && (
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted-foreground">{d.label}</span>
                        <span
                          className={`font-mono font-semibold ${
                            d.change > 0
                              ? "text-green-600 dark:text-green-400"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {d.change > 0 ? "+" : ""}
                          {d.change}
                        </span>
                      </div>
                    )}
                  </div>
                );
              }}
            />
            {minBalance < 0 && (
              <ReferenceLine
                y={0}
                stroke="hsl(var(--destructive))"
                strokeDasharray="4 4"
                opacity={0.6}
              />
            )}
            <Area
              type="stepAfter"
              dataKey="balance"
              stroke="hsl(var(--primary))"
              strokeWidth={2}
              fill="url(#balanceGradient)"
              dot={(props: Record<string, unknown>) => {
                const { cx, cy, payload } = props as {
                  cx: number;
                  cy: number;
                  payload: TimelinePoint;
                };
                if (payload.change === 0) return <g key={`dot-${payload.timestamp}`} />;
                const color =
                  payload.type === "receipt"
                    ? "rgb(34, 197, 94)"
                    : "rgb(239, 68, 68)";
                return (
                  <circle
                    key={`dot-${payload.timestamp}-${payload.label}`}
                    cx={cx}
                    cy={cy}
                    r={4}
                    fill={color}
                    stroke="hsl(var(--background))"
                    strokeWidth={2}
                  />
                );
              }}
              activeDot={{
                r: 6,
                stroke: "hsl(var(--primary))",
                strokeWidth: 2,
                fill: "hsl(var(--background))",
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function AdjustmentTable({ adjustments }: { adjustments: AdjustmentRecord[] }) {
  if (adjustments.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        No direct quantity adjustments found.
      </div>
    );
  }

  return (
    <div className="rounded-md border max-h-[400px] overflow-y-auto">
      <Table>
        <TableHeader className="sticky top-0 bg-background z-10">
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Old Qty</TableHead>
            <TableHead>New Qty</TableHead>
            <TableHead className="text-right">Change</TableHead>
            <TableHead>Changed By</TableHead>
            <TableHead>Notes</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {adjustments.map((a) => {
            const oldQty = Number(a.old_value);
            const newQty = Number(a.new_value);
            const delta = Number.isFinite(oldQty) && Number.isFinite(newQty) ? newQty - oldQty : null;
            return (
              <TableRow key={a.audit_id}>
                <TableCell className="text-sm">
                  {a.changed_at ? new Date(a.changed_at).toLocaleString() : "—"}
                </TableCell>
                <TableCell className="text-sm">{a.old_value ?? "—"}</TableCell>
                <TableCell className="text-sm">{a.new_value ?? "—"}</TableCell>
                <TableCell
                  className={`text-right font-medium text-sm ${
                    delta === null ? "" : delta >= 0 ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {delta === null ? "—" : `${delta >= 0 ? "+" : ""}${delta}`}
                </TableCell>
                <TableCell className="text-sm">{a.changed_by || "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{a.notes || "—"}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function IssueTable({ issues, onIssueClick }: { issues: IssueRecord[]; onIssueClick: (id: number) => void }) {
  if (issues.length === 0) {
    return <div className="py-8 text-center text-sm text-muted-foreground">No issues found.</div>;
  }

  return (
    <div className="rounded-md border max-h-[400px] overflow-y-auto">
      <Table>
        <TableHeader className="sticky top-0 bg-background z-10">
          <TableRow>
            <TableHead>Issue #</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>OGP Number</TableHead>
            <TableHead>DC Number</TableHead>
            <TableHead>Project</TableHead>
            <TableHead className="text-right">Qty</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {issues.map((i) => (
            <TableRow key={i.issue_id} className="cursor-pointer hover:bg-muted/50" onClick={() => onIssueClick(i.issue_id)}>
              <TableCell className="font-medium">#{i.issue_id}</TableCell>
              <TableCell>{i.issue_date ? new Date(i.issue_date).toLocaleDateString() : "—"}</TableCell>
              <TableCell>{i.ogp_number || "—"}</TableCell>
              <TableCell>{i.dc_number || "—"}</TableCell>
              <TableCell>{i.project_name || i.project_code || "—"}</TableCell>
              <TableCell className="text-right text-red-600 font-medium">-{i.quantity}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
