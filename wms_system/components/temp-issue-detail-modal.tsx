"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";

type TempIssueDetailModalProps = {
  open: boolean;
  onClose: () => void;
  tempIssueId: number | null;
};

type TempIssueLine = {
  temp_issue_line_id: number;
  part_number: string;
  quantity: number;
  returned_quantity: number;
  description: string | null;
  uom: string | null;
  serials?: string[];
};

type TempIssueHeader = {
  temp_issue_id: number;
  issue_time: string;
  issued_to: string | null;
  expected_return_date: string | null;
  actual_return_date: string | null;
  status: string | null;
  notes: string | null;
  project_code: number | null;
  project_name: string | null;
};

export function TempIssueDetailModal({ open, onClose, tempIssueId }: TempIssueDetailModalProps) {
  const [header, setHeader] = useState<TempIssueHeader | null>(null);
  const [lines, setLines] = useState<TempIssueLine[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !tempIssueId) {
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

        // Fetch temporary issue header
        const { data: headerData, error: headerError } = await supabase
          .from("temp_issues_headers")
          .select(`
            temp_issue_id,
            issue_time,
            issued_to,
            expected_return_date,
            actual_return_date,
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

        if (!cancelled && headerData) {
          // Get project code from first line (all lines should have same project_code)
          const projectCode = linesData && linesData.length > 0 ? (linesData[0] as { project_code: number | null }).project_code : null;
          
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
          const partNumbers = Array.from(new Set((linesData || []).map((line: { part_number: string }) => line.part_number)));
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

          setHeader({
            temp_issue_id: headerData.temp_issue_id,
            issue_time: headerData.issue_time,
            issued_to: headerData.issued_to,
            expected_return_date: headerData.expected_return_date,
            actual_return_date: headerData.actual_return_date,
            status: headerData.status,
            notes: headerData.notes,
            project_code: projectCode,
            project_name: projectName,
          });

          const mappedLines: TempIssueLine[] = ((linesData as unknown) as Array<{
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

          // Fetch serial numbers for each line
          const lineIds = mappedLines.map(l => l.temp_issue_line_id);
          if (lineIds.length > 0) {
            const { data: serialsData, error: serialsError } = await supabase
              .from("temp_issue_serials")
              .select("temp_issue_line_id, serial_number")
              .in("temp_issue_line_id", lineIds);

            if (serialsError) {
              console.error("Failed to fetch temp issue serials:", serialsError.message);
            }

            if (serialsData && serialsData.length > 0) {
              const serialsByLine: Record<number, string[]> = {};
              (serialsData as Array<{ temp_issue_line_id: number; serial_number: string }>).forEach((s) => {
                if (!serialsByLine[s.temp_issue_line_id]) {
                  serialsByLine[s.temp_issue_line_id] = [];
                }
                serialsByLine[s.temp_issue_line_id].push(s.serial_number);
              });
              for (const line of mappedLines) {
                line.serials = serialsByLine[line.temp_issue_line_id] || [];
              }
            }
          }
          
          setLines(mappedLines);
        }
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load temporary issue details");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [open, tempIssueId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Temporary Issue Details - #{tempIssueId}</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
            )}

            {loading ? (
              <div className="py-8 text-center text-muted-foreground">Loading temporary issue details...</div>
            ) : header ? (
              <div className="space-y-6">
                {/* Temporary Issue Header Info */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-muted/50 rounded-lg">
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">Issue Time</div>
                    <div className="text-sm">{new Date(header.issue_time).toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">Issued To</div>
                    <div className="text-sm">{header.issued_to || "—"}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">Project</div>
                    <div className="text-sm">{header.project_name || header.project_code || "—"}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">Status</div>
                    <div className="text-sm">
                      {header.status === "RETURNED" ? (
                        <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-green-100 text-green-800">
                          Returned
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800">
                          {header.status || "ISSUED"}
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">Expected Return</div>
                    <div className="text-sm">
                      {header.expected_return_date 
                        ? new Date(header.expected_return_date).toLocaleDateString()
                        : "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">Actual Return</div>
                    <div className="text-sm">
                      {header.actual_return_date 
                        ? new Date(header.actual_return_date).toLocaleDateString()
                        : "—"}
                    </div>
                  </div>
                </div>

                {header.notes && (
                  <div className="text-sm">
                    <div className="text-muted-foreground">Notes</div>
                    <div className="whitespace-pre-wrap">{header.notes}</div>
                  </div>
                )}

                {/* Temporary Issue Lines Table */}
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
                          <TableHead className="text-right">Returned</TableHead>
                          <TableHead className="text-right">Pending</TableHead>
                          <TableHead>Serial Numbers</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lines.length ? (
                          lines.map((line) => {
                            const pending = line.quantity - line.returned_quantity;
                            return (
                              <TableRow key={line.temp_issue_line_id}>
                                <TableCell className="font-medium">{line.part_number}</TableCell>
                                <TableCell>{line.description || "—"}</TableCell>
                                <TableCell>{line.uom || "—"}</TableCell>
                                <TableCell className="text-right">{line.quantity}</TableCell>
                                <TableCell className="text-right">{line.returned_quantity}</TableCell>
                                <TableCell className="text-right">
                                  {pending > 0 ? (
                                    <span className="text-orange-600 font-medium">{pending}</span>
                                  ) : (
                                    <span className="text-green-600">0</span>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {line.serials && line.serials.length > 0 ? (
                                    <div className="space-y-1">
                                      {line.serials.map((sn, idx) => (
                                        <div key={idx} className="text-sm bg-muted px-2 py-1 rounded">
                                          {sn}
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-muted-foreground">—</span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })
                        ) : (
                          <TableRow>
                            <TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">
                              No items found for this temporary issue.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-muted-foreground">Temporary issue not found.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default TempIssueDetailModal;

