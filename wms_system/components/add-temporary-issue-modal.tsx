"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { X, Plus } from "lucide-react";

type AddTemporaryIssueModalProps = {
  open: boolean;
  onClose: () => void;
  onIssueAdded?: () => void;
};

type Project = {
  project_code: string;
  project_name: string | null;
};

type ItemRow = {
  part_number: string;
  description: string | null;
  uom: string | null;
  quantity: number | null;
};

export function AddTemporaryIssueModal({ open, onClose, onIssueAdded }: AddTemporaryIssueModalProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectCode, setProjectCode] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ItemRow[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedLines, setSelectedLines] = useState<Record<string, string>>({});
  const [lineSerials, setLineSerials] = useState<Record<string, string[]>>({});
  const [serialInputs, setSerialInputs] = useState<Record<string, string>>({});
  const [issuedTo, setIssuedTo] = useState("");
  const [expectedReturnDate, setExpectedReturnDate] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const [projectSearch, setProjectSearch] = useState("");
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    // reset state when opened
    setProjectCode("");
    setSearch("");
    setItems([]);
    setSelectedLines({});
    setLineSerials({});
    setSerialInputs({});
    setIssuedTo("");
    setExpectedReturnDate("");
    setNotes("");
    setError(null);
    setPage(0);
    setProjectSearch("");
    setProjectDropdownOpen(false);

    (async () => {
      try {
        setLoadingProjects(true);
        const supabase = await createClient();
        const { data, error } = await supabase
          .from("projects")
          .select("project_code, project_name")
          .order("project_code", { ascending: true });
        if (error) throw error;
        setProjects((data as Array<{ project_code: number; project_name: string | null }> || []).map(r => ({
          project_code: String(r.project_code),
          project_name: r.project_name ?? null,
        })));
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Failed to load projects");
      } finally {
        setLoadingProjects(false);
      }
    })();
  }, [open]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.project-dropdown-container')) {
        setProjectDropdownOpen(false);
      }
    };
    if (projectDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [projectDropdownOpen]);

  useEffect(() => {
    if (!open) return;
    if (!projectCode) { setItems([]); return; }
    (async () => {
      try {
        setLoadingItems(true);
        const supabase = await createClient();
        const PAGE = 1000;
        let offset = 0;
        const all: Array<{ part_number: string; description: string | null; uom: string | null; quantity: number | null }> = [];
        while (true) {
          const { data, error } = await supabase
            .from("items")
            .select("part_number, description, uom, quantity")
            .eq("project_code", Number(projectCode))
            .gt("quantity", 0)
            .order("part_number", { ascending: true })
            .range(offset, offset + PAGE - 1);
          if (error) throw error;
          const rows = (data as Array<{ part_number: string; description: string | null; uom: string | null; quantity: number | null }>) || [];
          all.push(...rows);
          if (rows.length < PAGE) break;
          offset += PAGE;
        }
        setItems(all);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Failed to load items");
      } finally {
        setLoadingItems(false);
      }
    })();
  }, [open, projectCode]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(0);
  }, [search, projectCode]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(it =>
      it.part_number.toLowerCase().includes(q) ||
      (it.description || "").toLowerCase().includes(q)
    );
  }, [items, search]);

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(p =>
      p.project_code.toLowerCase().includes(q) ||
      (p.project_name || "").toLowerCase().includes(q)
    );
  }, [projects, projectSearch]);

  const selectedProject = projects.find(p => p.project_code === projectCode);

  const PAGE_SIZE = 5;
  const totalItems = filteredItems.length;
  const startIndex = page * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, totalItems);
  const pageItems = filteredItems.slice(startIndex, endIndex);
  const hasNext = endIndex < totalItems;
  const hasPrev = page > 0;

  const canContinue = useMemo(() => {
    if (busy) return false;
    if (!projectCode) return false;
    if (!issuedTo.trim()) return false;
    if (!expectedReturnDate) return false;
    const entries = Object.entries(selectedLines);
    if (!entries.length) return false;
    for (const [part, qtyStr] of entries) {
      const qty = Number(qtyStr);
      if (!Number.isFinite(qty) || qty <= 0) return false;
      const item = items.find(i => i.part_number === part);
      if (!item) return false;
      if ((item.quantity ?? 0) < qty) return false;
    }
    return true;
  }, [busy, projectCode, issuedTo, expectedReturnDate, selectedLines, items]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>New Temporary Issue</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
              <div className="space-y-1 relative project-dropdown-container">
                <Label htmlFor="projectCode">Project Code</Label>
                <div className="relative">
                  <Input
                    id="projectCode"
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    placeholder="Search or select a project"
                    value={projectDropdownOpen ? projectSearch : (selectedProject ? `${selectedProject.project_code}${selectedProject.project_name ? ` — ${selectedProject.project_name}` : ""}` : "")}
                    onChange={(e) => {
                      setProjectSearch(e.target.value);
                      setProjectDropdownOpen(true);
                      if (!e.target.value) {
                        setProjectCode("");
                      }
                    }}
                    onFocus={() => {
                      setProjectDropdownOpen(true);
                      setProjectSearch("");
                    }}
                    disabled={loadingProjects}
                  />
                  {projectDropdownOpen && filteredProjects.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg max-h-60 overflow-y-auto">
                      {filteredProjects.map(p => (
                        <div
                          key={p.project_code}
                          className="px-4 py-2 hover:bg-accent cursor-pointer border-b last:border-b-0 text-sm"
                          onClick={() => {
                            setProjectCode(p.project_code);
                            setProjectSearch("");
                            setProjectDropdownOpen(false);
                          }}
                        >
                          <div className="font-medium">{p.project_code}</div>
                          {p.project_name && (
                            <div className="text-xs text-muted-foreground">{p.project_name}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {projectDropdownOpen && filteredProjects.length === 0 && projectSearch && (
                    <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg p-4 text-sm text-muted-foreground text-center">
                      No projects found
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="issuedTo">Issued To <span className="text-red-500">*</span></Label>
                <Input
                  id="issuedTo"
                  placeholder="Enter person name"
                  value={issuedTo}
                  onChange={(e) => setIssuedTo(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="expectedReturnDate">Expected Return Date <span className="text-red-500">*</span></Label>
                <Input
                  id="expectedReturnDate"
                  type="date"
                  value={expectedReturnDate}
                  onChange={(e) => setExpectedReturnDate(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="search">Search Items</Label>
                <Input
                  id="search"
                  placeholder="Filter by part number or description"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  disabled={!projectCode}
                />
              </div>

              <div className="space-y-1 md:col-span-2">
                <Label htmlFor="notes">Notes</Label>
                <Input
                  id="notes"
                  placeholder="Enter notes (optional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="rounded-md border max-h-[400px] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background z-10">
                  <TableRow>
                    <TableHead className="w-[180px]">Part Number</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="w-[80px]">UOM</TableHead>
                    <TableHead className="w-[110px] text-right">Qty</TableHead>
                    <TableHead className="w-[200px]">Serial Numbers</TableHead>
                    <TableHead className="w-[100px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!projectCode ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                        Select a project to view its items.
                      </TableCell>
                    </TableRow>
                  ) : loadingItems ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                        Loading items...
                      </TableCell>
                    </TableRow>
                  ) : pageItems.length ? (
                    pageItems.map((it) => (
                      <TableRow key={it.part_number}>
                        <TableCell className="font-medium">{it.part_number}</TableCell>
                        <TableCell>{it.description || ""}</TableCell>
                        <TableCell>{it.uom || ""}</TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min="0"
                            className="h-8 w-24 text-right"
                            value={selectedLines[it.part_number] ?? ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              setSelectedLines(prev => {
                                const next = { ...prev };
                                if (v === "") {
                                  delete next[it.part_number];
                                  setLineSerials(ps => { const n = { ...ps }; delete n[it.part_number]; return n; });
                                  setSerialInputs(ps => { const n = { ...ps }; delete n[it.part_number]; return n; });
                                } else {
                                  next[it.part_number] = v;
                                }
                                return next;
                              });
                            }}
                            placeholder="0"
                          />
                          <div className="mt-1 text-xs text-muted-foreground">Avail: {it.quantity ?? 0}</div>
                        </TableCell>
                        <TableCell>
                          {selectedLines[it.part_number] ? (
                            <div className="space-y-1">
                              {(lineSerials[it.part_number] || []).map((sn, idx) => (
                                <div key={idx} className="flex items-center gap-1">
                                  <span className="text-xs bg-muted px-2 py-1 rounded flex-1 truncate">{sn}</span>
                                  <button
                                    type="button"
                                    className="text-muted-foreground hover:text-destructive"
                                    onClick={() => {
                                      setLineSerials(prev => ({
                                        ...prev,
                                        [it.part_number]: (prev[it.part_number] || []).filter((_, i) => i !== idx),
                                      }));
                                    }}
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              ))}
                              <div className="flex items-center gap-1">
                                <Input
                                  className="h-7 text-xs"
                                  placeholder="Serial #"
                                  value={serialInputs[it.part_number] || ""}
                                  onChange={(e) => setSerialInputs(prev => ({ ...prev, [it.part_number]: e.target.value }))}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      const val = (serialInputs[it.part_number] || "").trim();
                                      if (!val) return;
                                      setLineSerials(prev => ({
                                        ...prev,
                                        [it.part_number]: [...(prev[it.part_number] || []), val],
                                      }));
                                      setSerialInputs(prev => ({ ...prev, [it.part_number]: "" }));
                                    }
                                  }}
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 w-7 p-0"
                                  onClick={() => {
                                    const val = (serialInputs[it.part_number] || "").trim();
                                    if (!val) return;
                                    setLineSerials(prev => ({
                                      ...prev,
                                      [it.part_number]: [...(prev[it.part_number] || []), val],
                                    }));
                                    setSerialInputs(prev => ({ ...prev, [it.part_number]: "" }));
                                  }}
                                >
                                  <Plus className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant={selectedLines[it.part_number] ? "default" : "outline"}
                            size="sm"
                            onClick={() => {
                              setSelectedLines(prev => {
                                const next = { ...prev };
                                if (next[it.part_number]) {
                                  delete next[it.part_number];
                                  setLineSerials(ps => { const n = { ...ps }; delete n[it.part_number]; return n; });
                                  setSerialInputs(ps => { const n = { ...ps }; delete n[it.part_number]; return n; });
                                } else {
                                  next[it.part_number] = "";
                                }
                                return next;
                              });
                            }}
                          >
                            {selectedLines[it.part_number] ? "Selected" : "Select"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                        No items match your search.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="mt-3 flex items-center justify-between">
              <div className="text-xs text-muted-foreground">
                {totalItems > 0 ? `Showing ${startIndex + 1}-${endIndex} of ${totalItems}` : ""}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={!hasPrev} onClick={() => setPage(p => Math.max(0, p - 1))}>Previous</Button>
                <Button variant="outline" size="sm" disabled={!hasNext} onClick={() => setPage(p => (hasNext ? p + 1 : p))}>Next</Button>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
              <Button disabled={!canContinue} onClick={async () => {
                try {
                  setError(null);
                  setBusy(true);
                  const supabase = await createClient();

                  // Collect any unsaved serial input text before saving
                  const finalLineSerials = { ...lineSerials };
                  for (const [part, input] of Object.entries(serialInputs)) {
                    const val = input.trim();
                    if (val && selectedLines[part]) {
                      if (!finalLineSerials[part]) finalLineSerials[part] = [];
                      finalLineSerials[part] = [...finalLineSerials[part], val];
                    }
                  }
                  
                  // Validate all selected lines against latest stock
                  const entries = Object.entries(selectedLines).filter(([, v]) => String(v).trim() !== "");
                  // Fetch all selected items quantities in one go
                  const parts = entries.map(([p]) => p);
                  const { data: stockRows, error: stockErr } = await supabase
                    .from("items")
                    .select("part_number, quantity, id")
                    .in("part_number", parts)
                    .eq("project_code", Number(projectCode));
                  if (stockErr) throw stockErr;
                  const stockByPart: Record<string, { quantity: number; id: number }> = Object.fromEntries(
                    (stockRows as Array<{ part_number: string; quantity: number | null; id: number }> || []).map((r) => [
                      r.part_number,
                      { quantity: r.quantity ?? 0, id: r.id }
                    ])
                  );
                  
                  for (const [part, qtyStr] of entries) {
                    const need = Number(qtyStr);
                    const avail = stockByPart[part]?.quantity ?? 0;
                    if (!Number.isFinite(need) || need <= 0 || avail < need) {
                      setError(`Insufficient stock for ${part}. Available ${avail}, requested ${need}.`);
                      setBusy(false);
                      return;
                    }
                  }

                  // Create temporary issue header
                  const issueTime = new Date().toISOString();
                  const returnDate = new Date(expectedReturnDate + 'T23:59:59').toISOString();
                  
                  const { data: headerRows, error: hdrErr } = await supabase
                    .from("temp_issues_headers")
                    .insert({
                      issue_time: issueTime,
                      issued_to: issuedTo.trim(),
                      expected_return_date: returnDate,
                      status: "ISSUED",
                      notes: notes.trim() || null,
                      created_at: issueTime,
                    })
                    .select("temp_issue_id")
                    .limit(1);
                  
                  if (hdrErr) throw hdrErr;
                  const headerId = headerRows?.[0]?.temp_issue_id as number | undefined;
                  if (!headerId) throw new Error("Failed to create temporary issue header");

                  // Decrement stock first before creating lines to avoid inconsistent state
                  const stockUpdates: Array<{ itemId: number; part: string; requestedQty: number; originalQty: number }> = [];
                  
                  // First, validate and prepare all stock updates
                  for (const [part, qtyStr] of entries) {
                    const itemData = stockByPart[part];
                    if (!itemData) {
                      throw new Error(`Item data not found for part ${part}`);
                    }
                    
                    // Refetch current stock to ensure we have the latest value
                    const { data: currentItem, error: fetchErr } = await supabase
                      .from("items")
                      .select("quantity")
                      .eq("id", itemData.id)
                      .single();
                    
                    if (fetchErr) throw fetchErr;
                    if (!currentItem) {
                      throw new Error(`Item not found for part ${part}`);
                    }
                    
                    const currentQty = currentItem.quantity ?? 0;
                    const requestedQty = Number(qtyStr);
                    
                    // Double-check stock availability before decrementing
                    if (currentQty < requestedQty) {
                      throw new Error(`Insufficient stock for ${part}. Available ${currentQty}, requested ${requestedQty}. Stock may have changed.`);
                    }
                    
                    stockUpdates.push({ 
                      itemId: itemData.id, 
                      part, 
                      requestedQty,
                      originalQty: currentQty 
                    });
                  }

                  // Apply all stock decrements
                  let stockUpdateIndex = 0;
                  try {
                    for (const update of stockUpdates) {
                      const newQty = update.originalQty - update.requestedQty;
                      const { error: updErr } = await supabase
                        .from("items")
                        .update({ quantity: newQty })
                        .eq("id", update.itemId);
                      
                      if (updErr) throw updErr;
                      stockUpdateIndex++;
                    }
                  } catch (stockErr) {
                    // Rollback: restore stock for already decremented items
                    for (let i = 0; i < stockUpdateIndex; i++) {
                      const update = stockUpdates[i];
                      await supabase
                        .from("items")
                        .update({ quantity: update.originalQty })
                        .eq("id", update.itemId);
                    }
                    throw new Error(`Failed to update stock: ${stockErr instanceof Error ? stockErr.message : 'Unknown error'}`);
                  }

                  // Create temporary issue lines after stock is successfully decremented
                  const lineRows = entries.map(([part, qtyStr]) => ({
                    temp_issue_id: headerId,
                    part_number: part,
                    project_code: Number(projectCode),
                    quantity: Number(qtyStr),
                    returned_quantity: 0,
                  }));
                  
                  const { data: insertedLines, error: linesErr } = await supabase
                    .from("temp_issues_lines")
                    .insert(lineRows)
                    .select("temp_issue_line_id, part_number");
                  if (linesErr) {
                    // Rollback stock if lines insert fails
                    for (const update of stockUpdates) {
                      await supabase
                        .from("items")
                        .update({ quantity: update.originalQty })
                        .eq("id", update.itemId);
                    }
                    // Also delete the header since lines failed
                    await supabase
                      .from("temp_issues_headers")
                      .delete()
                      .eq("temp_issue_id", headerId);
                    throw new Error(`Failed to create issue lines: ${linesErr.message}`);
                  }

                  // Resolve the final line list — re-fetch if .select() returned nothing
                  let resolvedLines = insertedLines as Array<{ temp_issue_line_id: number; part_number: string }> | null;
                  if (!resolvedLines || resolvedLines.length === 0) {
                    const { data: refetchedLines, error: refetchErr } = await supabase
                      .from("temp_issues_lines")
                      .select("temp_issue_line_id, part_number")
                      .eq("temp_issue_id", headerId);
                    if (refetchErr) {
                      console.error("Failed to refetch lines:", refetchErr.message);
                    }
                    resolvedLines = (refetchedLines as Array<{ temp_issue_line_id: number; part_number: string }>) || [];
                  }

                  // Save serial numbers for items
                  const serialErrors: string[] = [];
                  if (resolvedLines && resolvedLines.length > 0) {
                    for (const line of resolvedLines) {
                      const serials = finalLineSerials[line.part_number];
                      if (serials && serials.length > 0) {
                        const serialRows = serials.map(sn => ({
                          temp_issue_line_id: line.temp_issue_line_id,
                          serial_number: sn,
                        }));
                        const { error: serialErr } = await supabase
                          .from("temp_issue_serials")
                          .insert(serialRows);
                        if (serialErr) {
                          console.error("Failed to save temp issue serials:", serialErr.message);
                          serialErrors.push(`${line.part_number}: ${serialErr.message}`);
                        }
                      }
                    }
                  }

                  if (serialErrors.length > 0) {
                    toast.warning(`Temporary issue created, but some serial numbers failed to save: ${serialErrors.join("; ")}`);
                  } else {
                    toast.success("Temporary issue created successfully");
                  }
                  onIssueAdded?.();
                  setBusy(false);
                  onClose();
                } catch (e: unknown) {
                  setError(e instanceof Error ? e.message : "Failed to save temporary issue");
                  setBusy(false);
                }
              }}>Save Temporary Issue</Button>
            </div>
          </CardContent>
        </Card>
      </div>

    </div>
  );
}

export default AddTemporaryIssueModal;

