"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Printer, Search, RotateCcw, Clock, ArrowLeft, CalendarPlus, Copy, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { AddIssueModal } from "@/components/add-issue-modal";
import { AddTemporaryIssueModal } from "@/components/add-temporary-issue-modal";
import { IssueDetailModal } from "@/components/issue-detail-modal";
import { EditIssueModal } from "@/components/edit-issue-modal";
import { EditTemporaryIssueModal } from "@/components/edit-temporary-issue-modal";
import { TempIssueDetailModal } from "@/components/temp-issue-detail-modal";
import { printTempIssue, printTempIssuesByPerson } from "@/components/temp-issue-print-modal";
import { ValidateReversalModal } from "@/components/validate-reversal-modal";
import { Pencil } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { useDebounce } from "@/lib/hooks/useDebounce";
import { fetchAllRows } from "@/lib/utils/fetchAllRows";

export default function IssuesPage() {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [tempIssueOpen, setTempIssueOpen] = useState(false);
  const [tempPartSearchOpen, setTempPartSearchOpen] = useState(false);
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
  const [editOpen, setEditOpen] = useState(false);
  const [editIssueId, setEditIssueId] = useState<number | null>(null);
  const [tempDetailOpen, setTempDetailOpen] = useState(false);
  const [selectedTempIssueId, setSelectedTempIssueId] = useState<number | null>(null);
  const [editTempOpen, setEditTempOpen] = useState(false);
  const [editTempIssueId, setEditTempIssueId] = useState<number | null>(null);
  const [searchOgp, setSearchOgp] = useState("");
  const [searchDc, setSearchDc] = useState("");
  const [searchProjectName, setSearchProjectName] = useState("");
  const [validateOpen, setValidateOpen] = useState(false);
  const [validateIssueId, setValidateIssueId] = useState<number | null>(null);
  const [copyFromIssue, setCopyFromIssue] = useState<{
    projectCode: string;
    ogpNumber?: string;
    dcNumber?: string;
    soNumber?: string;
    notes?: string;
    lines: Array<{ part_number: string; quantity: number }>;
  } | null>(null);
  
  // Debounce search inputs
  const debouncedSearchOgp = useDebounce(searchOgp, 300);
  const debouncedSearchDc = useDebounce(searchDc, 300);
  const debouncedSearchProjectName = useDebounce(searchProjectName, 300);
  
  // Temporary issues state
  const [tempIssues, setTempIssues] = useState<Array<{
    temp_issue_id: number;
    issue_time: string;
    issued_to: string | null;
    expected_return_date: string | null;
    actual_return_date: string | null;
    status: string | null;
    notes: string | null;
  }>>([]);
  const [tempIssuesLoading, setTempIssuesLoading] = useState(true);
  const [tempIssuesError, setTempIssuesError] = useState<string | null>(null);
  const [searchIssuedTo, setSearchIssuedTo] = useState("");
  const [searchStatus, setSearchStatus] = useState("");
  
  // Debounce temporary issue search inputs
  const debouncedSearchIssuedTo = useDebounce(searchIssuedTo, 300);
  const debouncedSearchStatus = useDebounce(searchStatus, 300);

  // Part number issue history search (temporary issues)
  const [partNumberSearch, setPartNumberSearch] = useState("");
  const debouncedPartNumberSearch = useDebounce(partNumberSearch, 300);
  const [partNumberHistory, setPartNumberHistory] = useState<Array<{
    temp_issue_line_id: number;
    temp_issue_id: number;
    part_number: string;
    quantity: number;
    returned_quantity: number | null;
    issue_time: string;
    issued_to: string | null;
    status: string | null;
    expected_return_date: string | null;
    actual_return_date: string | null;
  }>>([]);
  const [partNumberHistoryLoading, setPartNumberHistoryLoading] = useState(false);
  const [partNumberHistoryError, setPartNumberHistoryError] = useState<string | null>(null);

  // Fetch item issue history across all temporary issues whenever the part number search changes
  useEffect(() => {
    if (!tempPartSearchOpen) return;
    const query = debouncedPartNumberSearch.trim();
    if (!query) {
      setPartNumberHistory([]);
      setPartNumberHistoryError(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        setPartNumberHistoryLoading(true);
        setPartNumberHistoryError(null);
        const supabase = await createClient();

        // Load every matching line in batches of 1000. temp_issue_line_id is
        // the tiebreaker (many lines share one temp_issue_id).
        const data = await fetchAllRows(
          (from, to) =>
            supabase
              .from("temp_issues_lines")
              .select(`
                temp_issue_line_id,
                temp_issue_id,
                part_number,
                quantity,
                returned_quantity,
                temp_issues_headers:temp_issues_headers (
                  issue_time,
                  issued_to,
                  status,
                  expected_return_date,
                  actual_return_date
                )
              `)
              .ilike("part_number", `%${query}%`)
              .order("temp_issue_id", { ascending: false })
              .order("temp_issue_line_id", { ascending: false })
              .range(from, to),
          () => cancelled
        );

        if (!cancelled) {
          const mapped = ((data as unknown) as Array<{
            temp_issue_line_id: number;
            temp_issue_id: number;
            part_number: string;
            quantity: number;
            returned_quantity: number | null;
            temp_issues_headers?: {
              issue_time: string;
              issued_to: string | null;
              status: string | null;
              expected_return_date: string | null;
              actual_return_date: string | null;
            } | Array<{
              issue_time: string;
              issued_to: string | null;
              status: string | null;
              expected_return_date: string | null;
              actual_return_date: string | null;
            }> | null;
          }> || []).map((r) => {
            const header = Array.isArray(r.temp_issues_headers) ? r.temp_issues_headers[0] : r.temp_issues_headers;
            return {
              temp_issue_line_id: r.temp_issue_line_id,
              temp_issue_id: r.temp_issue_id,
              part_number: r.part_number,
              quantity: r.quantity,
              returned_quantity: r.returned_quantity,
              issue_time: header?.issue_time || "",
              issued_to: header?.issued_to ?? null,
              status: header?.status ?? null,
              expected_return_date: header?.expected_return_date ?? null,
              actual_return_date: header?.actual_return_date ?? null,
            };
          });
          setPartNumberHistory(mapped);
        }
      } catch (e: unknown) {
        if (!cancelled) setPartNumberHistoryError(e instanceof Error ? e.message : "Failed to search item history");
      } finally {
        if (!cancelled) setPartNumberHistoryLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [debouncedPartNumberSearch, tempPartSearchOpen, refreshKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();
        
        // Query issues_headers with project names
        // Load every issue in batches of 1000 (Supabase's per-request cap).
        // issue_id is unique, so ordering by it keeps batches consistent.
        const data = await fetchAllRows(
          (from, to) =>
            supabase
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
              .order("issue_id", { ascending: false })
              .range(from, to),
          () => cancelled
        );
        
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

  // Fetch temporary issues
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setTempIssuesLoading(true);
        setTempIssuesError(null);
        const supabase = await createClient();
        
        // Load every temporary issue in batches of 1000.
        // temp_issue_id is the tiebreaker (issue_time isn't unique).
        const data = await fetchAllRows(
          (from, to) =>
            supabase
              .from("temp_issues_headers")
              .select("*")
              .order("issue_time", { ascending: false })
              .order("temp_issue_id", { ascending: false })
              .range(from, to),
          () => cancelled
        );
        
        if (!cancelled) {
          setTempIssues((data || []) as Array<{
            temp_issue_id: number;
            issue_time: string;
            issued_to: string | null;
            expected_return_date: string | null;
            actual_return_date: string | null;
            status: string | null;
            notes: string | null;
          }>);
        }
      } catch (e: unknown) {
        if (!cancelled) setTempIssuesError(e instanceof Error ? e.message : "Failed to load temporary issues");
      } finally {
        if (!cancelled) setTempIssuesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [refreshKey]);

  // Filter issues based on search criteria (using debounced values)
  const filteredRows = useMemo(() => {
    return rows.filter((issue) => {
      const ogpMatch = !debouncedSearchOgp.trim() || 
        (issue.ogp_number && issue.ogp_number.toLowerCase().includes(debouncedSearchOgp.toLowerCase()));
      
      const dcMatch = !debouncedSearchDc.trim() || 
        (issue.dc_number && issue.dc_number.toLowerCase().includes(debouncedSearchDc.toLowerCase()));
      
      const projectMatch = !debouncedSearchProjectName.trim() || 
        (issue.project_name && issue.project_name.toLowerCase().includes(debouncedSearchProjectName.toLowerCase())) ||
        (issue.project_code && String(issue.project_code).toLowerCase().includes(debouncedSearchProjectName.toLowerCase()));
      
      return ogpMatch && dcMatch && projectMatch;
    });
  }, [rows, debouncedSearchOgp, debouncedSearchDc, debouncedSearchProjectName]);

  // Helper to compute display status for a temp issue
  const getDisplayStatus = useCallback((issue: typeof tempIssues[0]) => {
    const expectedReturn = issue.expected_return_date 
      ? new Date(issue.expected_return_date)
      : null;
    const isOverdue = expectedReturn && expectedReturn < new Date() && !issue.actual_return_date;
    
    if (isOverdue) return "OVERDUE";
    if (issue.status === "RETURNED") return "RETURNED";
    return issue.status || "ISSUED";
  }, []);

  // Filter and sort temporary issues based on search criteria (using debounced values)
  // Overdue issues are shown first
  const filteredTempIssues = useMemo(() => {
    const filtered = tempIssues.filter((issue) => {
      const issuedToMatch = !debouncedSearchIssuedTo.trim() || 
        (issue.issued_to && issue.issued_to.toLowerCase().includes(debouncedSearchIssuedTo.toLowerCase()));
      
      // Get computed display status for searching
      const displayStatus = getDisplayStatus(issue);
      const statusMatch = !debouncedSearchStatus.trim() || 
        displayStatus.toLowerCase().includes(debouncedSearchStatus.toLowerCase());
      
      return issuedToMatch && statusMatch;
    });

    // Sort: Overdue first, then by issue_time descending
    return filtered.sort((a, b) => {
      const aStatus = getDisplayStatus(a);
      const bStatus = getDisplayStatus(b);
      
      // Overdue items first
      if (aStatus === "OVERDUE" && bStatus !== "OVERDUE") return -1;
      if (bStatus === "OVERDUE" && aStatus !== "OVERDUE") return 1;
      
      // Then sort by issue_time descending (newest first)
      return new Date(b.issue_time).getTime() - new Date(a.issue_time).getTime();
    });
  }, [tempIssues, debouncedSearchIssuedTo, debouncedSearchStatus, getDisplayStatus]);

  const handlePrint = useCallback((issueId: number) => {
    router.push(`/dashboard/print-editor?type=issue&id=${issueId}`);
  }, [router]);

  const handlePrintTempIssue = useCallback((tempIssueId: number) => {
    printTempIssue(tempIssueId);
  }, []);

  const handleCopyIssue = useCallback(async (issueId: number) => {
    try {
      const supabase = await createClient();
      
      // Fetch the issue header
      const { data: issue, error: issueError } = await supabase
        .from("issues_headers")
        .select("project_code, ogp_number, dc_number, so_number, notes")
        .eq("issue_id", issueId)
        .single();
      
      if (issueError) throw issueError;
      
      // Fetch the issue lines with item details
      const { data: lines, error: linesError } = await supabase
        .from("issues_lines")
        .select(`
          quantity,
          items:items (
            part_number
          )
        `)
        .eq("issue_id", issueId);
      
      if (linesError) throw linesError;
      
      // Map the lines to the format needed by AddIssueModal
      const copyLines = (lines || []).map((line: { quantity: number; items: { part_number: string } | { part_number: string }[] | null }) => {
        const item = Array.isArray(line.items) ? line.items[0] : line.items;
        return {
          part_number: item?.part_number || "",
          quantity: line.quantity,
        };
      }).filter(line => line.part_number);
      
      // Set the copy data and open the modal
      setCopyFromIssue({
        projectCode: String(issue.project_code),
        ogpNumber: issue.ogp_number || undefined,
        dcNumber: issue.dc_number || undefined,
        soNumber: issue.so_number || undefined,
        notes: issue.notes ? `Copied from Issue #${issueId}: ${issue.notes}` : `Copied from Issue #${issueId}`,
        lines: copyLines,
      });
      setAddOpen(true);
      
      toast.success(`Copying items from Issue #${issueId}`);
    } catch (error) {
      console.error("Error copying issue:", error);
      toast.error(error instanceof Error ? error.message : "Failed to copy issue");
    }
  }, []);

  const handleReverseIssue = async (issueId: number) => {
    if (!confirm("Are you sure you want to reverse this issue? This will increment item quantities. This cannot be undone.")) {
      return;
    }

    try {
      const supabase = await createClient();

      const { error: rpcError } = await supabase.rpc('reverse_issue', {
        p_issue_id: issueId,
      });

      if (rpcError) throw rpcError;

      toast.success("Issue reversed successfully");
      setRefreshKey(prev => prev + 1);
    } catch (error) {
      console.error("Error reversing issue:", error);
      toast.error(error instanceof Error ? error.message : "Failed to reverse issue");
    }
  };

  const handleExtendTempIssue = async (tempIssueId: number) => {
    try {
      const supabase = await createClient();
      
      // Get current expected return date
      const { data: tempIssue, error: tempIssueError } = await supabase
        .from("temp_issues_headers")
        .select("expected_return_date, status")
        .eq("temp_issue_id", tempIssueId)
        .single();
      
      if (tempIssueError) throw tempIssueError;
      if (tempIssue.status === "RETURNED") {
        toast.error("Cannot extend a returned issue");
        return;
      }

      // Calculate new expected return date (add one day)
      const currentDate = tempIssue.expected_return_date 
        ? new Date(tempIssue.expected_return_date)
        : new Date();
      const newDate = new Date(currentDate);
      newDate.setDate(newDate.getDate() + 1);

      // Update the expected return date
      const { error: updateError } = await supabase
        .from("temp_issues_headers")
        .update({ expected_return_date: newDate.toISOString() })
        .eq("temp_issue_id", tempIssueId);
      
      if (updateError) throw updateError;

      toast.success("Temporary issue extended by one day");
      
      // Refresh the list
      setRefreshKey(prev => prev + 1);
    } catch (error) {
      console.error("Error extending temporary issue:", error);
      toast.error(error instanceof Error ? error.message : "Failed to extend temporary issue");
    }
  };

  const handleReturnTempIssue = async (tempIssueId: number) => {
    try {
      const supabase = await createClient();

      const { error: rpcError } = await supabase.rpc('return_temp_issue', {
        p_temp_issue_id: tempIssueId,
      });

      if (rpcError) throw rpcError;

      toast.success("Temporary issue marked as returned successfully");
      setRefreshKey(prev => prev + 1);
    } catch (error) {
      console.error("Error returning temporary issue:", error);
      toast.error(error instanceof Error ? error.message : "Failed to return temporary issue");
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
        <Button variant="outline" onClick={() => setTempIssueOpen(true)}>
          <Clock className="mr-2 h-4 w-4" />
          Temporary Issue
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Issue Management</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="regular" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="regular">Regular Issues</TabsTrigger>
              <TabsTrigger value="temporary">Temporary Issues</TabsTrigger>
            </TabsList>

            <TabsContent value="regular" className="mt-6">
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

                  {/* Results count */}
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm text-muted-foreground">
                      Showing {filteredRows.length} of {rows.length} issues
                    </p>
                  </div>

                  <div className="rounded-md border">
                    <div className="max-h-[600px] overflow-auto">
                      <Table>
                        <TableHeader className="sticky top-0 bg-background z-10">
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
                                  title="Print Issue"
                                >
                                  <Printer className="h-4 w-4" />
                                </Button>
                                {r.is_reversed ? (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setValidateIssueId(r.issue_id);
                                        setValidateOpen(true);
                                      }}
                                      className="h-8 w-8 p-0"
                                      title="Validate Reversal"
                                    >
                                      <ShieldCheck className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleCopyIssue(r.issue_id);
                                      }}
                                      className="h-8 w-8 p-0"
                                      title="Copy to New Issue"
                                    >
                                      <Copy className="h-4 w-4" />
                                    </Button>
                                  </>
                                ) : (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditIssueId(r.issue_id);
                                        setEditOpen(true);
                                      }}
                                      className="h-8 w-8 p-0"
                                      title="Edit Issue"
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </Button>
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
                                  </>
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
                  </div>
                </>
              )}
            </TabsContent>

            <TabsContent value="temporary" className="mt-6">
              {tempIssuesError ? (
                <div className="rounded-md border p-4 text-sm text-red-600 border-red-200 bg-red-50">{tempIssuesError}</div>
              ) : tempIssuesLoading ? (
                <div className="py-8 text-sm text-muted-foreground text-center">Loading temporary issues...</div>
              ) : (
                <>
                  {/* Search Filters */}
                  <div className="flex flex-wrap items-center gap-3 mb-4 p-4 bg-muted/50 rounded-lg">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <Search className="h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search by Issued To..."
                        value={searchIssuedTo}
                        onChange={(e) => setSearchIssuedTo(e.target.value)}
                        className="max-w-xs"
                      />
                    </div>
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <Search className="h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search by Status..."
                        value={searchStatus}
                        onChange={(e) => setSearchStatus(e.target.value)}
                        className="max-w-xs"
                      />
                    </div>
                    {debouncedSearchIssuedTo.trim() && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => printTempIssuesByPerson(debouncedSearchIssuedTo.trim())}
                        title="Print all temp issues for this person"
                      >
                        <Printer className="h-4 w-4 mr-1" />
                        Print All for Person
                      </Button>
                    )}
                    <Button
                      variant={tempPartSearchOpen ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setTempPartSearchOpen((prev) => !prev);
                        if (tempPartSearchOpen) {
                          setPartNumberSearch("");
                          setPartNumberHistory([]);
                        }
                      }}
                      title="Find item issue history by part number"
                    >
                      <Search className="h-4 w-4 mr-1" />
                      Search by Part Number
                    </Button>
                    {(searchIssuedTo || searchStatus) && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSearchIssuedTo("");
                          setSearchStatus("");
                        }}
                      >
                        Clear Filters
                      </Button>
                    )}
                  </div>

                  {tempPartSearchOpen && (
                    <div className="mb-4 p-4 bg-muted/50 rounded-lg space-y-3">
                      <div className="flex items-center gap-2">
                        <Search className="h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Enter a part number to see its temporary issue history..."
                          value={partNumberSearch}
                          onChange={(e) => setPartNumberSearch(e.target.value)}
                          className="max-w-sm"
                          autoFocus
                        />
                      </div>

                      {partNumberHistoryError ? (
                        <div className="rounded-md border p-3 text-sm text-red-600 border-red-200 bg-red-50">
                          {partNumberHistoryError}
                        </div>
                      ) : partNumberHistoryLoading ? (
                        <div className="py-4 text-sm text-muted-foreground text-center">Searching...</div>
                      ) : !debouncedPartNumberSearch.trim() ? (
                        <div className="py-2 text-sm text-muted-foreground">
                          Type a part number above to see every temporary issue it has appeared on.
                        </div>
                      ) : (
                        <div className="rounded-md border bg-background">
                          <div className="max-h-[300px] overflow-auto">
                            <Table>
                              <TableHeader className="sticky top-0 bg-background z-10">
                                <TableRow>
                                  <TableHead>Temp Issue ID</TableHead>
                                  <TableHead>Part Number</TableHead>
                                  <TableHead>Issued To</TableHead>
                                  <TableHead>Issue Time</TableHead>
                                  <TableHead className="text-right">Qty Issued</TableHead>
                                  <TableHead className="text-right">Qty Returned</TableHead>
                                  <TableHead>Status</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {partNumberHistory.length ? (
                                  partNumberHistory.map((h) => (
                                    <TableRow
                                      key={h.temp_issue_line_id}
                                      className="cursor-pointer hover:bg-muted/50"
                                      onClick={() => {
                                        setSelectedTempIssueId(h.temp_issue_id);
                                        setTempDetailOpen(true);
                                      }}
                                    >
                                      <TableCell className="font-medium">{h.temp_issue_id}</TableCell>
                                      <TableCell>{h.part_number}</TableCell>
                                      <TableCell>{h.issued_to || "—"}</TableCell>
                                      <TableCell>{h.issue_time ? new Date(h.issue_time).toLocaleString() : ""}</TableCell>
                                      <TableCell className="text-right">{h.quantity}</TableCell>
                                      <TableCell className="text-right">{h.returned_quantity ?? 0}</TableCell>
                                      <TableCell>
                                        {h.status === "RETURNED" ? (
                                          <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-green-100 text-green-800">
                                            Returned
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800">
                                            {h.status || "ISSUED"}
                                          </span>
                                        )}
                                      </TableCell>
                                    </TableRow>
                                  ))
                                ) : (
                                  <TableRow>
                                    <TableCell colSpan={7} className="h-20 text-center text-sm text-muted-foreground">
                                      No temporary issues found containing this part number.
                                    </TableCell>
                                  </TableRow>
                                )}
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Results count */}
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm text-muted-foreground">
                      Showing {filteredTempIssues.length} of {tempIssues.length} temporary issues
                    </p>
                  </div>

                  <div className="rounded-md border">
                    <div className="max-h-[600px] overflow-auto">
                      <Table>
                        <TableHeader className="sticky top-0 bg-background z-10">
                          <TableRow>
                            <TableHead>Temp Issue ID</TableHead>
                            <TableHead>Issue Time</TableHead>
                            <TableHead>Issued To</TableHead>
                            <TableHead>Expected Return</TableHead>
                            <TableHead>Actual Return</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Notes</TableHead>
                            <TableHead className="w-[100px]">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredTempIssues.length ? (
                            filteredTempIssues.map((temp) => {
                            const expectedReturn = temp.expected_return_date 
                              ? new Date(temp.expected_return_date)
                              : null;
                            const isOverdue = expectedReturn && expectedReturn < new Date() && !temp.actual_return_date;
                            
                            return (
                              <TableRow 
                                key={temp.temp_issue_id}
                                className="cursor-pointer hover:bg-muted/50"
                                onClick={() => {
                                  setSelectedTempIssueId(temp.temp_issue_id);
                                  setTempDetailOpen(true);
                                }}
                              >
                                <TableCell className="font-medium">
                                  {temp.temp_issue_id}
                                </TableCell>
                                <TableCell>
                                  {temp.issue_time ? new Date(temp.issue_time).toLocaleString() : ""}
                                </TableCell>
                                <TableCell>{temp.issued_to || "—"}</TableCell>
                                <TableCell>
                                  {expectedReturn 
                                    ? expectedReturn.toLocaleDateString()
                                    : "—"}
                                </TableCell>
                                <TableCell>
                                  {temp.actual_return_date 
                                    ? new Date(temp.actual_return_date).toLocaleDateString()
                                    : "—"}
                                </TableCell>
                                <TableCell>
                                  {isOverdue ? (
                                    <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-red-100 text-red-800">
                                      Overdue
                                    </span>
                                  ) : temp.status === "RETURNED" ? (
                                    <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-green-100 text-green-800">
                                      Returned
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800">
                                      {temp.status || "ISSUED"}
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell className="max-w-[200px] truncate" title={temp.notes || ""}>
                                  {temp.notes || "—"}
                                </TableCell>
                                <TableCell onClick={(e) => e.stopPropagation()}>
                                  <div className="flex items-center gap-2">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handlePrintTempIssue(temp.temp_issue_id);
                                      }}
                                      className="h-8 w-8 p-0"
                                      title="Print Temporary Issue"
                                    >
                                      <Printer className="h-4 w-4" />
                                    </Button>
                                    {temp.status !== "RETURNED" ? (
                                      <>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditTempIssueId(temp.temp_issue_id);
                                            setEditTempOpen(true);
                                          }}
                                          className="h-8 w-8 p-0"
                                          title="Edit Temporary Issue"
                                        >
                                          <Pencil className="h-4 w-4" />
                                        </Button>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleExtendTempIssue(temp.temp_issue_id);
                                          }}
                                          className="h-8"
                                          title="Extend by one day"
                                        >
                                          <CalendarPlus className="h-4 w-4 mr-1" />
                                          Extend
                                        </Button>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleReturnTempIssue(temp.temp_issue_id);
                                          }}
                                          className="h-8"
                                          title="Mark as Returned"
                                        >
                                          <ArrowLeft className="h-4 w-4 mr-1" />
                                          Return
                                        </Button>
                                      </>
                                    ) : (
                                      <span className="text-xs text-muted-foreground">Returned</span>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })
                          ) : (
                            <TableRow>
                              <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                                {tempIssues.length === 0 
                                  ? "No temporary issues found." 
                                  : "No temporary issues match your search criteria."}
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
          </Tabs>
        </CardContent>
      </Card>

      <AddIssueModal 
        open={addOpen} 
        onClose={() => {
          setAddOpen(false);
          setCopyFromIssue(null);
        }} 
        onIssueAdded={() => {
          setRefreshKey(prev => prev + 1);
          setCopyFromIssue(null);
        }}
        copyFrom={copyFromIssue}
      />

      <AddTemporaryIssueModal open={tempIssueOpen} onClose={() => setTempIssueOpen(false)} onIssueAdded={() => {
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

      <EditIssueModal
        open={editOpen}
        onClose={() => {
          setEditOpen(false);
          setEditIssueId(null);
        }}
        issueId={editIssueId}
        onIssueUpdated={() => {
          setRefreshKey(prev => prev + 1);
        }}
      />

      <EditTemporaryIssueModal
        open={editTempOpen}
        onClose={() => {
          setEditTempOpen(false);
          setEditTempIssueId(null);
        }}
        tempIssueId={editTempIssueId}
        onIssueUpdated={() => {
          setRefreshKey(prev => prev + 1);
        }}
      />

      <TempIssueDetailModal 
        open={tempDetailOpen} 
        onClose={() => {
          setTempDetailOpen(false);
          setSelectedTempIssueId(null);
        }} 
        tempIssueId={selectedTempIssueId} 
      />
      <ValidateReversalModal
        open={validateOpen}
        onClose={() => {
          setValidateOpen(false);
          setValidateIssueId(null);
        }}
        documentType="issue"
        documentId={validateIssueId}
      />
    </div>
  );
}

