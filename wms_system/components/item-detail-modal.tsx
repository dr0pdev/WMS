"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { Package, X, Printer } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { printItemDetails } from "@/components/item-print-modal";

type ItemDetailModalProps = {
  open: boolean;
  onClose: () => void;
  itemId: number | null;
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

type ReceiptHistory = {
  receipt_id: number;
  receipt_date: string;
  po_number: string | null;
  igp_number: string | null;
  quantity: number;
  vendor_name: string | null;
};

type IssueHistory = {
  issue_id: number;
  issue_date: string;
  ogp_number: string | null;
  dc_number: string | null;
  quantity: number;
  project_name: string | null;
};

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

export function ItemDetailModal({ open, onClose, itemId }: ItemDetailModalProps) {
  const [itemDetails, setItemDetails] = useState<ItemDetails | null>(null);
  const [receiptHistory, setReceiptHistory] = useState<ReceiptHistory[]>([]);
  const [issueHistory, setIssueHistory] = useState<IssueHistory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !itemId) {
      setItemDetails(null);
      setReceiptHistory([]);
      setIssueHistory([]);
      setError(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();

        // Fetch item details by ID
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
          setError("Item not found");
          return;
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

        if (!cancelled) {
          setItemDetails({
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
          });
        }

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
          .eq("item_id", item.id)
          .order("receipt_id", { ascending: false });

        if (receiptError) throw receiptError;

        if (!cancelled && receiptData) {
          const receipts: ReceiptHistory[] = (receiptData as ReceiptLineData[]).map((r) => {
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
          setReceiptHistory(receipts);
        }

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
          .eq("item_id", item.id)
          .order("issue_id", { ascending: false });

        if (issueError) throw issueError;

        if (!cancelled && issueData) {
          const issues: IssueHistory[] = (issueData as IssueLineData[]).map((i) => {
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
  }, [open, itemId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-hidden">
        <Card className="flex flex-col max-h-[90vh]">
          <CardHeader className="flex-row items-center justify-between border-b flex-shrink-0">
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              <CardTitle>
                {itemDetails ? itemDetails.part_number : "Item Details"}
              </CardTitle>
            </div>
            <div className="flex items-center gap-2">
              {itemDetails && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => printItemDetails(itemDetails.id)}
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
            ) : itemDetails ? (
              <div className="space-y-6">
                {/* Item Details */}
                <div>
                  <h3 className="text-lg font-semibold mb-3">Item Information</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 p-4 bg-muted/50 rounded-lg">
                    <div>
                      <div className="text-sm font-medium text-muted-foreground">Part Number</div>
                      <div className="text-sm font-medium">{itemDetails.part_number}</div>
                    </div>
                    <div>
                      <div className="text-sm font-medium text-muted-foreground">Description</div>
                      <div className="text-sm">{itemDetails.description}</div>
                    </div>
                    <div>
                      <div className="text-sm font-medium text-muted-foreground">UOM</div>
                      <div className="text-sm">{itemDetails.uom}</div>
                    </div>
                    <div>
                      <div className="text-sm font-medium text-muted-foreground">Quantity</div>
                      <div className="text-sm font-medium">{itemDetails.quantity}</div>
                    </div>
                    <div>
                      <div className="text-sm font-medium text-muted-foreground">Item Group</div>
                      <div className="text-sm">{itemDetails.item_group_name || "—"}</div>
                    </div>
                    <div>
                      <div className="text-sm font-medium text-muted-foreground">Project</div>
                      <div className="text-sm">{itemDetails.project_name || itemDetails.project_code || "—"}</div>
                    </div>
                    {itemDetails.item_location && (
                      <div>
                        <div className="text-sm font-medium text-muted-foreground">Location</div>
                        <div className="text-sm">{itemDetails.item_location}</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* History Tabs */}
                <Tabs defaultValue="receipts" className="w-full">
                  <TabsList>
                    <TabsTrigger value="receipts">
                      Receipts ({receiptHistory.length})
                    </TabsTrigger>
                    <TabsTrigger value="issues">
                      Issues ({issueHistory.length})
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
                            <TableHead className="text-right">Quantity</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {receiptHistory.length > 0 ? (
                            receiptHistory.map((receipt) => (
                              <TableRow key={receipt.receipt_id}>
                                <TableCell className="font-medium">
                                  #{receipt.receipt_id}
                                </TableCell>
                                <TableCell>
                                  {new Date(receipt.receipt_date).toLocaleDateString()}
                                </TableCell>
                                <TableCell>{receipt.po_number || "—"}</TableCell>
                                <TableCell>{receipt.igp_number || "—"}</TableCell>
                                <TableCell>{receipt.vendor_name || "—"}</TableCell>
                                <TableCell className="text-right">{receipt.quantity}</TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                                No receipt history found for this item.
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
                          {issueHistory.length > 0 ? (
                            issueHistory.map((issue) => (
                              <TableRow key={issue.issue_id}>
                                <TableCell className="font-medium">
                                  #{issue.issue_id}
                                </TableCell>
                                <TableCell>
                                  {new Date(issue.issue_date).toLocaleDateString()}
                                </TableCell>
                                <TableCell>{issue.ogp_number || "—"}</TableCell>
                                <TableCell>{issue.dc_number || "—"}</TableCell>
                                <TableCell>{issue.project_name || "—"}</TableCell>
                                <TableCell className="text-right">{issue.quantity}</TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                                No issue history found for this item.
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
  );
}

