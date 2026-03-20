"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Printer, Search, RotateCcw, Clock, ArrowLeft, CalendarPlus, Copy } from "lucide-react";
import { Input } from "@/components/ui/input";
import { AddIssueModal } from "@/components/add-issue-modal";
import { AddTemporaryIssueModal } from "@/components/add-temporary-issue-modal";
import { IssueDetailModal } from "@/components/issue-detail-modal";
import { EditIssueModal } from "@/components/edit-issue-modal";
import { EditTemporaryIssueModal } from "@/components/edit-temporary-issue-modal";
import { TempIssueDetailModal } from "@/components/temp-issue-detail-modal";
import { printIssue } from "@/components/issue-print-modal";
import { printTempIssue, printTempIssuesByPerson } from "@/components/temp-issue-print-modal";
import { Pencil } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { useDebounce } from "@/lib/hooks/useDebounce";

export default function IssuesPage() {
  const [addOpen, setAddOpen] = useState(false);
  const [tempIssueOpen, setTempIssueOpen] = useState(false);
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
          .order("issue_id", { ascending: false });
        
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

  // Fetch temporary issues
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setTempIssuesLoading(true);
        setTempIssuesError(null);
        const supabase = await createClient();
        
        const { data, error } = await supabase
          .from("temp_issues_headers")
          .select("*")
          .order("issue_time", { ascending: false });
        
        if (error) throw error;
        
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
    printIssue(issueId);
  }, []);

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
      
      // Check if already returned
      const { data: tempIssue, error: tempIssueError } = await supabase
        .from("temp_issues_headers")
        .select("status")
        .eq("temp_issue_id", tempIssueId)
        .single();
      
      if (tempIssueError) throw tempIssueError;
      if (tempIssue.status === "RETURNED") {
        toast.error("This temporary issue has already been returned");
        return;
      }

      // Get all temporary issue lines
      const { data: lines, error: linesError } = await supabase
        .from("temp_issues_lines")
        .select("temp_issue_line_id, part_number, project_code, quantity, returned_quantity")
        .eq("temp_issue_id", tempIssueId);
      
      if (linesError) throw linesError;
      if (!lines || lines.length === 0) {
        toast.error("No items found in this temporary issue");
        return;
      }

      // Increment quantities for each line
      for (const line of lines) {
        // Calculate how much needs to be returned (quantity - already returned)
        const alreadyReturned = line.returned_quantity ?? 0;
        const toReturn = (line.quantity ?? 0) - alreadyReturned;
        
        if (toReturn <= 0) continue; // Already fully returned
        
        // Find the item by part_number and project_code
        const { data: item, error: itemError } = await supabase
          .from("items")
          .select("id, quantity, description, uom, item_group_id, item_location")
          .eq("part_number", line.part_number)
          .eq("project_code", line.project_code)
          .maybeSingle();
        
        if (itemError) throw itemError;
        
        if (!item) {
          // Item doesn't exist - this shouldn't happen, but if it does, we need to create it
          // First, try to get item details from another project or get default values
          const { data: similarItem } = await supabase
            .from("items")
            .select("description, uom, item_group_id, item_location")
            .eq("part_number", line.part_number)
            .limit(1)
            .maybeSingle();
          
          // Create the item with the returned quantity
          const { error: createError } = await supabase
            .from("items")
            .insert({
              part_number: line.part_number,
              description: similarItem?.description || line.part_number,
              uom: similarItem?.uom || "Nos",
              quantity: toReturn,
              project_code: line.project_code,
              item_group_id: similarItem?.item_group_id || null,
              item_location: similarItem?.item_location || null,
            });
          
          if (createError) {
            console.error(`Failed to create item for part_number: ${line.part_number}, project_code: ${line.project_code}`, createError);
            throw new Error(`Failed to restore item ${line.part_number}: ${createError.message}`);
          }
          
          // Update returned_quantity to match quantity (fully returned)
          const { error: lineUpdateError } = await supabase
            .from("temp_issues_lines")
            .update({ returned_quantity: line.quantity })
            .eq("temp_issue_line_id", line.temp_issue_line_id);
          
          if (lineUpdateError) throw lineUpdateError;
          continue;
        }
        
        // Increment the quantity
        const newQty = (item.quantity ?? 0) + toReturn;
        
        const { error: updateError } = await supabase
          .from("items")
          .update({ quantity: newQty })
          .eq("id", item.id);
        
        if (updateError) throw updateError;
        
        // Update returned_quantity to match quantity (fully returned)
        const { error: lineUpdateError } = await supabase
          .from("temp_issues_lines")
          .update({ returned_quantity: line.quantity })
          .eq("temp_issue_line_id", line.temp_issue_line_id);
        
        if (lineUpdateError) throw lineUpdateError;
      }

      // Mark temporary issue as returned and set actual return date
      const returnDate = new Date().toISOString();
      const { error: returnError } = await supabase
        .from("temp_issues_headers")
        .update({ 
          status: "RETURNED",
          actual_return_date: returnDate
        })
        .eq("temp_issue_id", tempIssueId);
      
      if (returnError) throw returnError;

      toast.success("Temporary issue marked as returned successfully");
      
      // Refresh the list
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
    </div>
  );
}

