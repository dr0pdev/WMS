"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Printer } from "lucide-react";
import { AddIssueModal } from "@/components/add-issue-modal";
import { IssueDetailModal } from "@/components/issue-detail-modal";
import { printIssue } from "@/components/issue-print-modal";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";

export default function IssuesPage() {
  const [addOpen, setAddOpen] = useState(false);
  const [rows, setRows] = useState<Array<{
    issue_id: number;
    issue_date: string;
    project_code: string | null;
    project_name: string | null;
    ogp_number: string | null;
    dc_number: string | null;
    notes: string | null;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedIssueId, setSelectedIssueId] = useState<number | null>(null);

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
            notes,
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
            notes: string | null;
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
              notes: r.notes,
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

  const handlePrint = (issueId: number) => {
    printIssue(issueId);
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
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Issue ID</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead>OGP</TableHead>
                    <TableHead>DC</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead className="w-[100px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.length ? (
                    rows.map((r) => (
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
                        <TableCell className="max-w-[200px] truncate" title={r.notes || ""}>
                          {r.notes || ""}
                        </TableCell>
                        <TableCell>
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
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                        No issues found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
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

