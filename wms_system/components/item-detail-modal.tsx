"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createClient } from "@/lib/supabase/client";
import { Package, X, Printer } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { printItemDetails } from "@/components/item-print-modal";
import { ReceiptViewModal } from "@/components/receipt-view-modal";
import { IssueDetailModal } from "@/components/issue-detail-modal";

type ItemDetailModalProps = {
  open: boolean;
  onClose: () => void;
  partNumber: string | null;
};

type ItemDetails = {
  id: number;
  part_number: string;
  description: string;
  uom: string;
  quantity: number;
  item_group_id: number | null;
  project_code: string | null;
  item_location: string | null;
  item_group_name: string | null;
  project_name: string | null;
};

type ProjectQuantity = {
  project_code: string | null;
  project_name: string | null;
  quantity: number;
  item_id: number;
};

type ReceiptHistory = {
  receipt_id: number;
  receipt_date: string;
  po_number: string | null;
  igp_number: string | null;
  quantity: number;
  vendor_name: string | null;
  project_code: string | null;
};

type IssueHistory = {
  issue_id: number;
  issue_date: string;
  ogp_number: string | null;
  dc_number: string | null;
  quantity: number;
  project_name: string | null;
  project_code: string | null;
};

export function ItemDetailModal({ open, onClose, partNumber }: ItemDetailModalProps) {
  const [allItems, setAllItems] = useState<ItemDetails[]>([]);
  const [projectQuantities, setProjectQuantities] = useState<ProjectQuantity[]>([]);
  const [selectedProjectCode, setSelectedProjectCode] = useState<string | null>(null);
  const [receiptHistory, setReceiptHistory] = useState<ReceiptHistory[]>([]);
  const [issueHistory, setIssueHistory] = useState<IssueHistory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [selectedReceiptId, setSelectedReceiptId] = useState<number | null>(null);
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [selectedIssueId, setSelectedIssueId] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !partNumber) {
      setAllItems([]);
      setProjectQuantities([]);
      setReceiptHistory([]);
      setIssueHistory([]);
      setError(null);
      setSelectedProjectCode(null);
      setReceiptModalOpen(false);
      setIssueModalOpen(false);
      setSelectedReceiptId(null);
      setSelectedIssueId(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();

        // Fetch all items with this part_number across all projects
        const { data: itemsData, error: itemsError } = await supabase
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
          .eq("part_number", partNumber)
          .order("project_code", { ascending: true, nullsFirst: false });

        if (itemsError) throw itemsError;
        if (!itemsData || itemsData.length === 0) {
          setError("No items found with this part number");
          return;
        }

        const items = itemsData as Array<{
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
        }>;

        const processedItems: ItemDetails[] = items.map((item) => {
          const itemGroup = Array.isArray(item.item_groups) ? item.item_groups[0] : item.item_groups;
          const project = Array.isArray(item.projects) ? item.projects[0] : item.projects;
          return {
            id: item.id,
            part_number: item.part_number,
            description: item.description,
            uom: item.uom,
            quantity: item.quantity,
            item_group_id: item.item_group_id,
            project_code: item.project_code,
            item_location: item.item_location,
            item_group_name: itemGroup?.name || null,
            project_name: project?.project_name || null,
          };
        });

        // Calculate quantity distribution across projects
        const projectQtyMap = new Map<string | null, { project_name: string | null; quantity: number; item_id: number }>();
        for (const item of processedItems) {
          const key = item.project_code;
          const existing = projectQtyMap.get(key);
          if (existing) {
            existing.quantity += item.quantity;
          } else {
            projectQtyMap.set(key, {
              project_name: item.project_name,
              quantity: item.quantity,
              item_id: item.id,
            });
          }
        }

        const projectQtys: ProjectQuantity[] = Array.from(projectQtyMap.entries()).map(([code, data]) => ({
          project_code: code,
          project_name: data.project_name,
          quantity: data.quantity,
          item_id: data.item_id,
        }));

        if (!cancelled) {
          setAllItems(processedItems);
          setProjectQuantities(projectQtys);
          // Set first project as default selection if available
          if (projectQtys.length > 0) {
            setSelectedProjectCode(projectQtys[0].project_code);
          } else {
            setSelectedProjectCode(null);
          }
        }

        // Fetch receipt history for all items with this part_number
        const itemIds = processedItems.map(item => item.id);
        const { data: receiptData, error: receiptError } = await supabase
          .from("receipt_lines")
          .select(`
            receipt_id,
            quantity,
            item_id,
            receipt_headers:receipt_headers!inner (
              created_at,
              po_number,
              igp_number,
              project_code,
              vendors:vendors (
                vendor_name
              )
            )
          `)
          .in("item_id", itemIds)
          .order("receipt_id", { ascending: false });

        if (receiptError) throw receiptError;

        if (!cancelled && receiptData) {
          const receipts: ReceiptHistory[] = receiptData.map((r: { receipt_id: number; item_id: number; quantity: number; receipt_headers: { created_at: string; po_number: string | null; igp_number: string | null; project_code: string | null; vendors: { vendor_name: string } | { vendor_name: string }[] | null } | { created_at: string; po_number: string | null; igp_number: string | null; project_code: string | null; vendors: { vendor_name: string } | { vendor_name: string }[] | null }[] | null }) => {
            const header = Array.isArray(r.receipt_headers) ? r.receipt_headers[0] : r.receipt_headers;
            const vendor = Array.isArray(header?.vendors) ? header.vendors[0] : header?.vendors;
            // Find the item to get its project_code
            const item = processedItems.find(it => it.id === r.item_id);
            return {
              receipt_id: r.receipt_id,
              receipt_date: header?.created_at || "",
              po_number: header?.po_number || null,
              igp_number: header?.igp_number || null,
              quantity: r.quantity || 0,
              vendor_name: vendor?.vendor_name || null,
              project_code: item?.project_code || header?.project_code || null,
            };
          });
          setReceiptHistory(receipts);
        }

        // Fetch issue history for all items with this part_number
        const { data: issueData, error: issueError } = await supabase
          .from("issues_lines")
          .select(`
            issue_id,
            quantity,
            item_id,
            issues_headers:issues_headers!inner (
              issue_date,
              ogp_number,
              dc_number,
              project_code,
              projects:projects (
                project_name
              )
            )
          `)
          .in("item_id", itemIds)
          .order("issue_id", { ascending: false });

        if (issueError) throw issueError;

        if (!cancelled && issueData) {
          const issues: IssueHistory[] = issueData.map((i: { issue_id: number; item_id: number; quantity: number; issues_headers: { issue_date: string; ogp_number: string | null; dc_number: string | null; project_code: string | null; projects: { project_name: string } | { project_name: string }[] | null } | { issue_date: string; ogp_number: string | null; dc_number: string | null; project_code: string | null; projects: { project_name: string } | { project_name: string }[] | null }[] | null }) => {
            const header = Array.isArray(i.issues_headers) ? i.issues_headers[0] : i.issues_headers;
            const project = Array.isArray(header?.projects) ? header.projects[0] : header?.projects;
            // Find the item to get its project_code
            const item = processedItems.find(it => it.id === i.item_id);
            return {
              issue_id: i.issue_id,
              issue_date: header?.issue_date || "",
              ogp_number: header?.ogp_number || null,
              dc_number: header?.dc_number || null,
              quantity: i.quantity || 0,
              project_name: project?.project_name || null,
              project_code: item?.project_code || header?.project_code || null,
            };
          });
          setIssueHistory(issues);
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load item details");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, partNumber]);

  // Filter receipts and issues by selected project
  const filteredReceipts = selectedProjectCode !== null
    ? receiptHistory.filter(r => r.project_code === selectedProjectCode)
    : receiptHistory;

  const filteredIssues = selectedProjectCode !== null
    ? issueHistory.filter(i => i.project_code === selectedProjectCode)
    : issueHistory;

  // Get first item for display (they all have same part_number and description)
  const displayItem = allItems.length > 0 ? allItems[0] : null;
  const totalQuantity = projectQuantities.reduce((sum, pq) => sum + pq.quantity, 0);

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        <div className="absolute inset-0 bg-black/50" onClick={onClose} />
        <div className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-hidden">
          <Card className="flex flex-col max-h-[90vh]">
            <CardHeader className="flex-row items-center justify-between border-b flex-shrink-0">
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                <CardTitle>
                  {displayItem ? displayItem.part_number : "Item Details"}
                </CardTitle>
              </div>
              <div className="flex items-center gap-2">
                {displayItem && (
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => {
                      // Print first item's details (or we could print all)
                      if (allItems.length > 0) {
                        printItemDetails(allItems[0].id);
                      }
                    }}
                    title="Print Item Details"
                  >
                    <Printer className="h-4 w-4 mr-2" />
                    Print
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={onClose}>
                  <X className="h-4 w-4 mr-2" />
                  Close
                </Button>
              </div>
            </CardHeader>
            <CardContent className="overflow-y-auto flex-1">
              {error && (
                <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}
              {loading ? (
                <div className="py-8 text-sm text-muted-foreground text-center">
                  Loading item details...
                </div>
              ) : displayItem ? (
                <div className="space-y-6">
                  {/* Item Details */}
                  <div>
                    <h3 className="text-lg font-semibold mb-3">Item Information</h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4 bg-muted/50 rounded-lg">
                      <div>
                        <div className="text-sm font-medium text-muted-foreground">Part Number</div>
                        <div className="text-sm font-medium">{displayItem.part_number}</div>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-muted-foreground">Description</div>
                        <div className="text-sm">{displayItem.description}</div>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-muted-foreground">UOM</div>
                        <div className="text-sm">{displayItem.uom}</div>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-muted-foreground">Total Quantity</div>
                        <div className="text-sm font-medium">{totalQuantity}</div>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-muted-foreground">Item Group</div>
                        <div className="text-sm">{displayItem.item_group_name || "—"}</div>
                      </div>
                    </div>
                  </div>

                  {/* Quantity Distribution */}
                  <div>
                    <h3 className="text-lg font-semibold mb-3">Quantity Distribution by Project</h3>
                    <div className="rounded-md border max-h-[200px] overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Project</TableHead>
                            <TableHead className="text-right">Quantity</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {projectQuantities.length > 0 ? (
                            projectQuantities.map((pq, idx) => (
                              <TableRow key={idx}>
                                <TableCell>
                                  {pq.project_name || pq.project_code || "No Project"}
                                </TableCell>
                                <TableCell className="text-right font-medium">
                                  {pq.quantity}
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={2} className="h-24 text-center text-sm text-muted-foreground">
                                No quantity distribution data available.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  {/* Project Filter */}
                  <div>
                    <h3 className="text-lg font-semibold mb-3">Filter by Project</h3>
                    <Select
                      value={selectedProjectCode || "all"}
                      onValueChange={(value) => setSelectedProjectCode(value === "all" ? null : value)}
                    >
                      <SelectTrigger className="w-full max-w-xs">
                        <SelectValue placeholder="Select a project" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Projects</SelectItem>
                        {projectQuantities.map((pq, idx) => (
                          <SelectItem key={idx} value={pq.project_code || "null"}>
                            {pq.project_name || pq.project_code || "No Project"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* History Tabs */}
                  <Tabs defaultValue="receipts" className="w-full">
                    <TabsList>
                      <TabsTrigger value="receipts">
                        Receipts ({filteredReceipts.length})
                      </TabsTrigger>
                      <TabsTrigger value="issues">
                        Issues ({filteredIssues.length})
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="receipts" className="mt-4">
                      <div className="rounded-md border max-h-[400px] overflow-y-auto">
                        <Table>
                          <TableHeader className="sticky top-0 bg-background z-10">
                            <TableRow>
                              <TableHead>Receipt ID</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead>PO Number</TableHead>
                              <TableHead>IGP Number</TableHead>
                              <TableHead>Vendor</TableHead>
                              <TableHead>Project</TableHead>
                              <TableHead className="text-right">Quantity</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredReceipts.length > 0 ? (
                              filteredReceipts.map((receipt) => (
                                <TableRow 
                                  key={receipt.receipt_id}
                                  className="cursor-pointer hover:bg-muted/50"
                                  onClick={() => {
                                    setSelectedReceiptId(receipt.receipt_id);
                                    setReceiptModalOpen(true);
                                  }}
                                >
                                  <TableCell className="font-medium">
                                    #{receipt.receipt_id}
                                  </TableCell>
                                  <TableCell>
                                    {new Date(receipt.receipt_date).toLocaleDateString()}
                                  </TableCell>
                                  <TableCell>{receipt.po_number || "—"}</TableCell>
                                  <TableCell>{receipt.igp_number || "—"}</TableCell>
                                  <TableCell>{receipt.vendor_name || "—"}</TableCell>
                                  <TableCell>
                                    {projectQuantities.find(pq => pq.project_code === receipt.project_code)?.project_name || 
                                     receipt.project_code || "—"}
                                  </TableCell>
                                  <TableCell className="text-right">{receipt.quantity}</TableCell>
                                </TableRow>
                              ))
                            ) : (
                              <TableRow>
                                <TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">
                                  {receiptHistory.length === 0
                                    ? "No receipt history found for this item."
                                    : "No receipts found for the selected project."}
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    </TabsContent>

                    <TabsContent value="issues" className="mt-4">
                      <div className="rounded-md border max-h-[400px] overflow-y-auto">
                        <Table>
                          <TableHeader className="sticky top-0 bg-background z-10">
                            <TableRow>
                              <TableHead>Issue ID</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead>OGP Number</TableHead>
                              <TableHead>DC Number</TableHead>
                              <TableHead>Project</TableHead>
                              <TableHead className="text-right">Quantity</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredIssues.length > 0 ? (
                              filteredIssues.map((issue) => (
                                <TableRow 
                                  key={issue.issue_id}
                                  className="cursor-pointer hover:bg-muted/50"
                                  onClick={() => {
                                    setSelectedIssueId(issue.issue_id);
                                    setIssueModalOpen(true);
                                  }}
                                >
                                  <TableCell className="font-medium">
                                    #{issue.issue_id}
                                  </TableCell>
                                  <TableCell>
                                    {new Date(issue.issue_date).toLocaleDateString()}
                                  </TableCell>
                                  <TableCell>{issue.ogp_number || "—"}</TableCell>
                                  <TableCell>{issue.dc_number || "—"}</TableCell>
                                  <TableCell>
                                    {issue.project_name || 
                                     projectQuantities.find(pq => pq.project_code === issue.project_code)?.project_name ||
                                     issue.project_code || "—"}
                                  </TableCell>
                                  <TableCell className="text-right">{issue.quantity}</TableCell>
                                </TableRow>
                              ))
                            ) : (
                              <TableRow>
                                <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                                  {issueHistory.length === 0
                                    ? "No issue history found for this item."
                                    : "No issues found for the selected project."}
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    </TabsContent>
                  </Tabs>
                </div>
              ) : (
                <div className="py-8 text-sm text-muted-foreground text-center">
                  Item not found.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Receipt Detail Modal */}
      <ReceiptViewModal
        open={receiptModalOpen}
        onClose={() => {
          setReceiptModalOpen(false);
          setSelectedReceiptId(null);
        }}
        receiptId={selectedReceiptId}
      />

      {/* Issue Detail Modal */}
      <IssueDetailModal
        open={issueModalOpen}
        onClose={() => {
          setIssueModalOpen(false);
          setSelectedIssueId(null);
        }}
        issueId={selectedIssueId}
      />
    </>
  );
}
