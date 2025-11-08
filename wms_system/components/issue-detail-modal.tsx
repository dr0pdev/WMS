"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";

type IssueDetailModalProps = {
  open: boolean;
  onClose: () => void;
  issueId: number | null;
};

type IssueLine = {
  issue_line_id: number;
  part_number: string;
  quantity: number;
  description: string | null;
  uom: string | null;
  serials?: Array<{
    serial_id: number;
    serial_number: string;
  }>;
};

type IssueHeader = {
  issue_id: number;
  issue_date: string;
  project_code: string | null;
  project_name: string | null;
  ogp_number: string | null;
  dc_number: string | null;
  so_number: string | null;
  notes: string | null;
};

export function IssueDetailModal({ open, onClose, issueId }: IssueDetailModalProps) {
  const [header, setHeader] = useState<IssueHeader | null>(null);
  const [lines, setLines] = useState<IssueLine[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !issueId) {
      setHeader(null);
      setLines([]);
      setError(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();

        // Fetch issue header with project name
        const { data: headerData, error: headerError } = await supabase
          .from("issues_headers")
          .select(`
            issue_id,
            issue_date,
            project_code,
            ogp_number,
            dc_number,
            so_number,
            notes,
            projects:projects (
              project_name
            )
          `)
          .eq("issue_id", issueId)
          .single();

        if (headerError) throw headerError;

        // Fetch issue lines with item details
        const { data: linesData, error: linesError } = await supabase
          .from("issues_lines")
          .select(`
            issue_line_id,
            item_id,
            quantity,
            items!item_id (
              part_number,
              description,
              uom
            )
          `)
          .eq("issue_id", issueId)
          .order("issue_line_id", { ascending: true});

        if (linesError) throw linesError;

        // Fetch serial numbers for each line
        const lineIds = (linesData || []).map((line: { issue_line_id: number }) => line.issue_line_id);
        let serialsData: Array<{ issue_line_id: number; item_serials: { serial_id: number; serial_number: string } }> = [];
        if (lineIds.length > 0) {
          const { data: serials, error: serialsError } = await supabase
            .from("issue_serials")
            .select(`
              issue_line_id,
              item_serials!inner (
                serial_id,
                serial_number
              )
            `)
            .in("issue_line_id", lineIds);
          
          if (serialsError) throw serialsError;
          serialsData = (serials as unknown as Array<{ issue_line_id: number; item_serials: { serial_id: number; serial_number: string } }>) || [];
        }

        if (!cancelled) {
          const hdr = (headerData as unknown) as {
            issue_id: number;
            issue_date: string;
            project_code: string | null;
            ogp_number: string | null;
            dc_number: string | null;
            so_number: string | null;
            notes: string | null;
            projects?: { project_name: string } | { project_name: string }[] | null;
          };
          // Handle projects as either single object or array
          const project = Array.isArray(hdr.projects) ? hdr.projects[0] : hdr.projects;
          setHeader({
            issue_id: hdr.issue_id,
            issue_date: hdr.issue_date,
            project_code: hdr.project_code,
            project_name: project?.project_name || null,
            ogp_number: hdr.ogp_number,
            dc_number: hdr.dc_number,
            so_number: hdr.so_number,
            notes: hdr.notes,
          });
          
          // Group serials by issue_line_id
          const serialsByLineId: Record<number, Array<{ serial_id: number; serial_number: string }>> = {};
          serialsData.forEach((serial) => {
            if (!serialsByLineId[serial.issue_line_id]) {
              serialsByLineId[serial.issue_line_id] = [];
            }
            serialsByLineId[serial.issue_line_id].push({
              serial_id: serial.item_serials.serial_id,
              serial_number: serial.item_serials.serial_number,
            });
          });

          const mappedLines = ((linesData as unknown) as Array<{ issue_line_id: number; item_id: number; quantity: number; items?: { part_number: string; description: string; uom: string } }>|| []).map((line) => ({
            issue_line_id: line.issue_line_id,
            part_number: line.items?.part_number || "",
            quantity: line.quantity,
            description: line.items?.description || null,
            uom: line.items?.uom || null,
            serials: serialsByLineId[line.issue_line_id] || [],
          }));
          setLines(mappedLines);
        }
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load issue details");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [open, issueId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Issue Details - #{issueId}</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
            )}

            {loading ? (
              <div className="py-8 text-center text-muted-foreground">Loading issue details...</div>
            ) : header ? (
              <div className="space-y-6">
                {/* Issue Header Info */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-muted/50 rounded-lg">
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">Issue Date</div>
                    <div className="text-sm">{new Date(header.issue_date).toLocaleDateString()}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">Project</div>
                    <div className="text-sm">{header.project_name || header.project_code || "—"}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">OGP Number</div>
                    <div className="text-sm">{header.ogp_number || "—"}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">DC Number</div>
                    <div className="text-sm">{header.dc_number || "—"}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">SO Number</div>
                    <div className="text-sm">{header.so_number || "—"}</div>
                  </div>
                </div>

                {header.notes && (
                  <div className="text-sm">
                    <div className="text-muted-foreground">Notes</div>
                    <div className="whitespace-pre-wrap">{header.notes}</div>
                  </div>
                )}

                {/* Issue Lines Table */}
                <div>
                  <h3 className="text-lg font-semibold mb-3">Items Issued</h3>
                  <div className="rounded-md border max-h-[400px] overflow-y-auto">
                    <Table>
                      <TableHeader className="sticky top-0 bg-background z-10">
                        <TableRow>
                          <TableHead>Part Number</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>UOM</TableHead>
                          <TableHead className="text-right">Quantity</TableHead>
                          <TableHead>Serial Numbers</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lines.length ? (
                          lines.map((line) => (
                            <TableRow key={line.issue_line_id}>
                              <TableCell className="font-medium">{line.part_number}</TableCell>
                              <TableCell>{line.description || "—"}</TableCell>
                              <TableCell>{line.uom || "—"}</TableCell>
                              <TableCell className="text-right">{line.quantity}</TableCell>
                              <TableCell>
                                {line.serials && line.serials.length > 0 ? (
                                  <div className="space-y-1">
                                    {line.serials.map((serial) => (
                                      <div key={serial.serial_id} className="text-sm bg-muted px-2 py-1 rounded">
                                        {serial.serial_number}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                              No items found for this issue.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground">Issue not found.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default IssueDetailModal;
