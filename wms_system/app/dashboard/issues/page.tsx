"use client";

import { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Printer, Search, RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { AddIssueModal } from "@/components/add-issue-modal";
import { IssueDetailModal } from "@/components/issue-detail-modal";
import { printIssue } from "@/components/issue-print-modal";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

export default function IssuesPage() {
  const [addOpen, setAddOpen] = useState(false);
  const [rows, setRows] = useState<Array<{
    issue_id: number;
    issue_date: string;
    project_code: string | null;
    project_name: string | null;
    ogp_number: string | null;
    dc_number: string | null;
    so_number: string | null;
    notes: string | null;
    is_reversed: boolean | null;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedIssueId, setSelectedIssueId] = useState<number | null>(null);
  const [searchOgp, setSearchOgp] = useState("");
  const [searchDc, setSearchDc] = useState("");
  const [searchProjectName, setSearchProjectName] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();
        
        // Query issues_headers with project names
        const { data, error } = await supabase
          .from("issues_headers")
          .select(`
            issue_id,
            issue_date,
            project_code,
            ogp_number,
            dc_number,
            so_number,
            notes,
            is_reversed,
            projects:projects (
              project_name
            )
          `)
          .order("issue_date", { ascending: false });
        
        if (error) {
          console.error("IssuesHeaders query error:", error);
          throw error;
        }
        console.log("IssuesHeaders data:", data);
        
        if (!cancelled) {
          const mapped = ((data as unknown) as Array<{
            issue_id: number;
            issue_date: string;
            project_code: string | null;
            ogp_number: string | null;
            dc_number: string | null;
            so_number: string | null;
            notes: string | null;
            is_reversed: boolean | null;
            projects?: { project_name: string } | { project_name: string }[] | null;
          }> || []).map((r) => {
            // Handle projects as either single object or array
            const project = Array.isArray(r.projects) ? r.projects[0] : r.projects;
            return {
              issue_id: r.issue_id,
              issue_date: r.issue_date,
              project_code: r.project_code,
              project_name: project?.project_name || null,
              ogp_number: r.ogp_number,
              dc_number: r.dc_number,
              so_number: r.so_number,
              notes: r.notes,
              is_reversed: r.is_reversed ?? false,
            };
          });
          console.log("Issues mapped data:", mapped);
          setRows(mapped);
        }
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load issues");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [refreshKey]);

  // Filter issues based on search criteria
  const filteredRows = useMemo(() => {
    return rows.filter((issue) => {
      const ogpMatch = !searchOgp.trim() || 
        (issue.ogp_number && issue.ogp_number.toLowerCase().includes(searchOgp.toLowerCase()));
      
      const dcMatch = !searchDc.trim() || 
        (issue.dc_number && issue.dc_number.toLowerCase().includes(searchDc.toLowerCase()));
      
      const projectMatch = !searchProjectName.trim() || 
        (issue.project_name && issue.project_name.toLowerCase().includes(searchProjectName.toLowerCase())) ||
        (issue.project_code && String(issue.project_code).toLowerCase().includes(searchProjectName.toLowerCase()));
      
      return ogpMatch && dcMatch && projectMatch;
    });
  }, [rows, searchOgp, searchDc, searchProjectName]);

  const handlePrint = (issueId: number) => {
    printIssue(issueId);
  };

  const handleReverseIssue = async (issueId: number) => {
    if (!confirm("Are you sure you want to reverse this issue? This will increment item quantities and return serials to available pool. This cannot be undone.")) {
      return;
    }

    try {
      const supabase = await createClient();
      
      // Check if already reversed
      const { data: issue, error: issueError } = await supabase
        .from("issues_headers")
        .select("is_reversed")
        .eq("issue_id", issueId)
        .single();
      
      if (issueError) throw issueError;
      if (issue.is_reversed) {
        toast.error("This issue has already been reversed");
        return;
      }

      // Get all issue lines
      const { data: lines, error: linesError } = await supabase
        .from("issues_lines")
        .select("issue_line_id, item_id, quantity")
        .eq("issue_id", issueId);
      
      if (linesError) throw linesError;
      if (!lines || lines.length === 0) {
        toast.error("No items found in this issue");
        return;
      }

      // Increment quantities for each line (opposite of issuing)
      for (const line of lines) {
        const { data: item, error: itemError } = await supabase
          .from("items")
          .select("quantity")
          .eq("id", line.item_id)
          .single();
        
        if (itemError) throw itemError;
        
        const newQty = (item.quantity ?? 0) + (line.quantity ?? 0);
        
        const { error: updateError } = await supabase
          .from("items")
          .update({ quantity: newQty })
          .eq("id", line.item_id);
        
        if (updateError) throw updateError;
      }

      // Remove serial associations (return serials to available pool)
      const lineIds = lines.map(l => l.issue_line_id);
      if (lineIds.length > 0) {
        const { error: serialsError } = await supabase
          .from("issue_serials")
          .delete()
          .in("issue_line_id", lineIds);
        
        if (serialsError) throw serialsError;
      }

      // Mark issue as reversed
      const { error: reverseError } = await supabase
        .from("issues_headers")
        .update({ is_reversed: true })
        .eq("issue_id", issueId);
      
      if (reverseError) throw reverseError;

      toast.success("Issue reversed successfully");
      
      // Refresh the list
      setRefreshKey(prev => prev + 1);
    } catch (error) {
      console.error("Error reversing issue:", error);
      toast.error(error instanceof Error ? error.message : "Failed to reverse issue");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Issues</h1>
        <p className="text-muted-foreground">
          Track items issued to projects
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Issue
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Issue Management</CardTitle>
        </CardHeader>
        <CardContent>
          {error ? (
            <div className="rounded-md border p-4 text-sm text-red-600 border-red-200 bg-red-50">{error}</div>
          ) : loading ? (
            <div className="py-8 text-sm text-muted-foreground text-center">Loading issues...</div>
          ) : (
            <>
              {/* Search Filters */}
              <div className="flex flex-wrap items-center gap-3 mb-4 p-4 bg-muted/50 rounded-lg">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by OGP Number..."
                    value={searchOgp}
                    onChange={(e) => setSearchOgp(e.target.value)}
                    className="max-w-xs"
                  />
                </div>
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by DC Number..."
                    value={searchDc}
                    onChange={(e) => setSearchDc(e.target.value)}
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
                {(searchOgp || searchDc || searchProjectName) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchOgp("");
                      setSearchDc("");
                      setSearchProjectName("");
                    }}
                  >
                    Clear Filters
                  </Button>
                )}
              </div>

              <div className="rounded-md border">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Issue ID</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead>OGP</TableHead>
                    <TableHead>DC</TableHead>
                    <TableHead>SO Number</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-[100px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.length ? (
                    filteredRows.map((r) => (
                      <TableRow key={r.issue_id}>
                        <TableCell 
                          className="font-medium cursor-pointer hover:bg-muted/50" 
                          onClick={() => {
                            setSelectedIssueId(r.issue_id);
                            setDetailOpen(true);
                          }}
                        >
                          {r.issue_id}
                        </TableCell>
                        <TableCell 
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => {
                            setSelectedIssueId(r.issue_id);
                            setDetailOpen(true);
                          }}
                        >
                          {r.issue_date ? new Date(r.issue_date).toLocaleString() : ""}
                        </TableCell>
                        <TableCell 
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => {
                            setSelectedIssueId(r.issue_id);
                            setDetailOpen(true);
                          }}
                        >
                          {r.project_name || r.project_code || ""}
                        </TableCell>
                        <TableCell 
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => {
                            setSelectedIssueId(r.issue_id);
                            setDetailOpen(true);
                          }}
                        >
                          {r.ogp_number || ""}
                        </TableCell>
                        <TableCell 
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => {
                            setSelectedIssueId(r.issue_id);
                            setDetailOpen(true);
                          }}
                        >
                          {r.dc_number || ""}
                        </TableCell>
                        <TableCell 
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => {
                            setSelectedIssueId(r.issue_id);
                            setDetailOpen(true);
                          }}
                        >
                          {r.so_number || ""}
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate" title={r.notes || ""}>
                          {r.notes || ""}
                        </TableCell>
                        <TableCell>
                          {r.is_reversed ? (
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
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePrint(r.issue_id);
                              }}
                              className="h-8 w-8 p-0"
                            >
                              <Printer className="h-4 w-4" />
                            </Button>
                            {!r.is_reversed && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleReverseIssue(r.issue_id);
                                }}
                                className="h-8 w-8 p-0"
                                title="Reverse Issue"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={9} className="h-24 text-center text-sm text-muted-foreground">
                        {rows.length === 0 
                          ? "No issues found." 
                          : "No issues match your search criteria."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            </>
          )}
        </CardContent>
      </Card>

      <AddIssueModal open={addOpen} onClose={() => setAddOpen(false)} onIssueAdded={() => {
        setRefreshKey(prev => prev + 1);
      }} />

      <IssueDetailModal 
        open={detailOpen} 
        onClose={() => {
          setDetailOpen(false);
          setSelectedIssueId(null);
        }} 
        issueId={selectedIssueId} 
      />
    </div>
  );
}

