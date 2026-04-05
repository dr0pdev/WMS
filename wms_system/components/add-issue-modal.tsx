"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SerialSelectionModal } from "@/components/serial-selection-modal";
import { createClient } from "@/lib/supabase/client";

type CopyFromIssue = {
  projectCode: string;
  ogpNumber?: string;
  dcNumber?: string;
  soNumber?: string;
  notes?: string;
  lines: Array<{
    part_number: string;
    quantity: number;
  }>;
};

type AddIssueModalProps = {
  open: boolean;
  onClose: () => void;
  onIssueAdded?: () => void;
  copyFrom?: CopyFromIssue | null;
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
  item_group_id: number | null;
  isSerialized?: boolean;
};

type SerialRow = {
  serial_id: number;
  serial_number: string;
  part_number: string;
};

export function AddIssueModal({ open, onClose, onIssueAdded, copyFrom }: AddIssueModalProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectCode, setProjectCode] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ItemRow[]>([]);
  const [itemGroups, setItemGroups] = useState<Array<{ item_group_id: number; name: string }>>([]);
  const [selectedItemGroupId, setSelectedItemGroupId] = useState<string>("all");
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [loadingItemGroups, setLoadingItemGroups] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedLines, setSelectedLines] = useState<Record<string, string>>({});
  const [selectedSerials, setSelectedSerials] = useState<Record<string, number[]>>({});
  const [, setAvailableSerials] = useState<Record<string, SerialRow[]>>({});
  const [ogpNumber, setOgpNumber] = useState("");
  const [dcNumber, setDcNumber] = useState("");
  const [soNumber, setSoNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const [serialModalOpen, setSerialModalOpen] = useState(false);
  const [currentPartForSerial, setCurrentPartForSerial] = useState<string>("");
  const [projectSearch, setProjectSearch] = useState("");
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    // reset state when opened
    setProjectCode(copyFrom?.projectCode || "");
    setSearch("");
    setItems([]);
    setSelectedItemGroupId("all");
    setSelectedLines({});
    setSelectedSerials({});
    setAvailableSerials({});
    setOgpNumber(copyFrom?.ogpNumber || "");
    setDcNumber(copyFrom?.dcNumber || "");
    setSoNumber(copyFrom?.soNumber || "");
    setNotes(copyFrom?.notes || "");
    setError(null);
    setPage(0);
    setSerialModalOpen(false);
    setCurrentPartForSerial("");
    setProjectSearch("");
    setProjectDropdownOpen(false);

    (async () => {
      try {
        setLoadingProjects(true);
        setLoadingItemGroups(true);
        const supabase = await createClient();
        
        // Fetch projects and item groups in parallel
        const [projectsRes, itemGroupsRes] = await Promise.all([
          supabase
            .from("projects")
            .select("project_code, project_name")
            .order("project_code", { ascending: true }),
          supabase
            .from("item_groups")
            .select("item_group_id, name")
            .order("name", { ascending: true })
        ]);

        if (projectsRes.error) throw projectsRes.error;
        setProjects((projectsRes.data as Array<{ project_code: number; project_name: string | null }> || []).map(r => ({
          project_code: String(r.project_code),
          project_name: r.project_name ?? null,
        })));

        if (itemGroupsRes.error) throw itemGroupsRes.error;
        setItemGroups((itemGroupsRes.data as Array<{ item_group_id: number; name: string }> || []));
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Failed to load data");
      } finally {
        setLoadingProjects(false);
        setLoadingItemGroups(false);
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
        const { data, error } = await supabase
          .from("items")
          .select("part_number, description, uom, quantity, project_code, item_group_id")
          .eq("project_code", Number(projectCode))
          .gt("quantity", 0)
          .order("part_number", { ascending: true });
        if (error) throw error;
        
        const itemsData = (data as Array<{ part_number: string; description: string | null; uom: string | null; quantity: number | null; project_code: number | null; item_group_id: number | null }> || [])
          .filter(r => (r.quantity ?? 0) > 0)
          .map((r) => ({
            part_number: r.part_number,
            description: r.description ?? null,
            uom: r.uom ?? null,
            quantity: r.quantity ?? null,
            item_group_id: r.item_group_id ?? null,
          }));
        
        // Check which items have serials
        const partNumbers = itemsData.map(item => item.part_number);
        if (partNumbers.length > 0) {
          const { data: serialsData } = await supabase
            .from("item_serials")
            .select("serial_id, serial_number, part_number")
            .in("part_number", partNumbers)
            .eq("project_code", Number(projectCode));
          
          // Group serials by part number
          const serialsByPart: Record<string, SerialRow[]> = {};
          (serialsData as Array<{ serial_id: number; serial_number: string; part_number: string }> || []).forEach((serial) => {
            if (!serialsByPart[serial.part_number]) {
              serialsByPart[serial.part_number] = [];
            }
            serialsByPart[serial.part_number].push({
              serial_id: serial.serial_id,
              serial_number: serial.serial_number,
              part_number: serial.part_number,
            });
          });
          
          setAvailableSerials(serialsByPart);
          
          // Mark items as serialized if they have serials
          const itemsWithSerialFlag = itemsData.map(item => ({
            ...item,
            isSerialized: !!serialsByPart[item.part_number]?.length,
          }));
          setItems(itemsWithSerialFlag);
        } else {
          setItems(itemsData);
        }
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
  }, [search, projectCode, selectedItemGroupId]);

  // Pre-fill selected lines when copying from another issue
  const [copyApplied, setCopyApplied] = useState(false);
  
  useEffect(() => {
    if (!open) {
      setCopyApplied(false);
      return;
    }
    if (!copyFrom || items.length === 0 || copyApplied) return;
    
    const newSelectedLines: Record<string, string> = {};
    for (const line of copyFrom.lines) {
      // Only add if item exists in this project and has stock
      const item = items.find(i => i.part_number === line.part_number);
      if (item && (item.quantity ?? 0) > 0) {
        // Use the minimum of requested quantity and available quantity
        const qty = Math.min(line.quantity, item.quantity ?? 0);
        newSelectedLines[line.part_number] = String(qty);
      }
    }
    
    if (Object.keys(newSelectedLines).length > 0) {
      setSelectedLines(newSelectedLines);
      setCopyApplied(true);
    }
  }, [open, copyFrom, items, copyApplied]);

  const filteredItems = useMemo(() => {
    let filtered = items;
    
    // Filter by item group
    if (selectedItemGroupId && selectedItemGroupId !== "all") {
      filtered = filtered.filter(it => 
        it.item_group_id !== null && String(it.item_group_id) === selectedItemGroupId
      );
    }
    
    // Filter by search query
    const q = search.trim().toLowerCase();
    if (q) {
      filtered = filtered.filter(it =>
        it.part_number.toLowerCase().includes(q) ||
        (it.description || "").toLowerCase().includes(q)
      );
    }
    
    return filtered;
  }, [items, search, selectedItemGroupId]);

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
    const entries = Object.entries(selectedLines);
    if (!entries.length) return false;
    for (const [part, qtyStr] of entries) {
      const qty = Number(qtyStr);
      if (!Number.isFinite(qty) || qty <= 0) return false;
      const item = items.find(i => i.part_number === part);
      if (!item) return false;
      if ((item.quantity ?? 0) < qty) return false;
      
      // For serialized items, check that serial count matches quantity
      if (item.isSerialized) {
        const selectedSerialIds = selectedSerials[part] || [];
        if (selectedSerialIds.length !== qty) return false;
      }
    }
    return true;
  }, [busy, projectCode, selectedLines, selectedSerials, items]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        <Card className="flex flex-col h-full">
          <CardHeader className="flex-row items-center justify-between pb-3">
            <CardTitle className="text-lg">New Issue</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto">
            {error && (
              <div className="mb-2 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>
            )}

            {/* Filters Row - Compact */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
              <div className="space-y-1 relative project-dropdown-container">
                <Label htmlFor="projectCode" className="text-xs">Project Code</Label>
                <div className="relative">
                  <Input
                    id="projectCode"
                    className="h-8 w-full rounded-md border border-input bg-background px-2 pr-7 text-sm"
                    placeholder="Search project"
                    value={projectDropdownOpen ? projectSearch : (selectedProject ? `${selectedProject.project_code}${selectedProject.project_name ? ` — ${selectedProject.project_name}` : ""}` : "")}
                    onChange={(e) => {
                      const value = e.target.value;
                      setProjectSearch(value);
                      if (!value.trim()) {
                        setProjectCode("");
                        setProjectDropdownOpen(false);
                      } else {
                        setProjectDropdownOpen(true);
                      }
                    }}
                    onFocus={() => {
                      setProjectDropdownOpen(true);
                      setProjectSearch("");
                    }}
                    onBlur={(e) => {
                      const target = e.currentTarget;
                      setTimeout(() => {
                        if (target && !target.contains(document.activeElement)) {
                          setProjectDropdownOpen(false);
                        }
                      }, 200);
                    }}
                    disabled={loadingProjects}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck="false"
                  />
                  {projectCode && !projectDropdownOpen && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setProjectCode("");
                        setProjectSearch("");
                        setProjectDropdownOpen(false);
                      }}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      tabIndex={-1}
                    >
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                  {projectDropdownOpen && filteredProjects.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg max-h-60 overflow-y-auto">
                      {filteredProjects.map(p => (
                        <div
                          key={p.project_code}
                          className="px-3 py-1.5 hover:bg-accent cursor-pointer border-b last:border-b-0 text-sm"
                          onMouseDown={(e) => {
                            e.preventDefault();
                          }}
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
                    <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg p-3 text-sm text-muted-foreground text-center">
                      No projects found
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="itemGroup" className="text-xs">Item Group</Label>
                <Select
                  value={selectedItemGroupId}
                  onValueChange={setSelectedItemGroupId}
                  disabled={!projectCode || loadingItemGroups}
                >
                  <SelectTrigger id="itemGroup" className="h-8 text-sm">
                    <SelectValue placeholder={loadingItemGroups ? "Loading..." : "All"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Item Groups</SelectItem>
                    {itemGroups.map((group) => (
                      <SelectItem key={group.item_group_id} value={String(group.item_group_id)}>
                        {group.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="search" className="text-xs">Search Items</Label>
                <Input
                  id="search"
                  className="h-8 text-sm"
                  placeholder="Part number or description"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  disabled={!projectCode}
                />
              </div>
            </div>

            {/* Optional Fields - Collapsible */}
            <details className="mb-2">
              <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground mb-2">
                Optional Fields (OGP, DC, SO, Notes)
              </summary>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
                <div className="space-y-1">
                  <Label htmlFor="ogpNumber" className="text-xs">OGP</Label>
                  <Input
                    id="ogpNumber"
                    className="h-8 text-sm"
                    placeholder="OGP (optional)"
                    value={ogpNumber}
                    onChange={(e) => setOgpNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dcNumber" className="text-xs">DC</Label>
                  <Input
                    id="dcNumber"
                    className="h-8 text-sm"
                    placeholder="DC (optional)"
                    value={dcNumber}
                    onChange={(e) => setDcNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="soNumber" className="text-xs">SO</Label>
                  <Input
                    id="soNumber"
                    className="h-8 text-sm"
                    placeholder="SO (optional)"
                    value={soNumber}
                    onChange={(e) => setSoNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="notes" className="text-xs">Notes</Label>
                  <Input
                    id="notes"
                    className="h-8 text-sm"
                    placeholder="Notes (optional)"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
            </details>

            <div className="rounded-md border max-h-[300px] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background z-10">
                  <TableRow>
                    <TableHead className="w-[150px] text-xs">Part Number</TableHead>
                    <TableHead className="text-xs">Description</TableHead>
                    <TableHead className="w-[80px] text-xs">UOM</TableHead>
                    <TableHead className="w-[100px] text-right text-xs">Qty</TableHead>
                    <TableHead className="w-[100px] text-xs"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!projectCode ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                        Select a project to view its items.
                      </TableCell>
                    </TableRow>
                  ) : loadingItems ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                        Loading items...
                      </TableCell>
                    </TableRow>
                  ) : pageItems.length ? (
                    pageItems.map((it) => (
                      <TableRow key={it.part_number}>
                        <TableCell className="font-medium">{it.part_number}</TableCell>
                        <TableCell>{it.description || ""}</TableCell>
                        <TableCell>{it.uom || ""}</TableCell>
                        <TableCell className="text-right py-2">
                          <div className="flex flex-col gap-1 items-end">
                            <Input
                              type="number"
                              min="0"
                              className="h-7 w-20 text-right text-sm"
                              value={selectedLines[it.part_number] ?? ""}
                              onChange={(e) => {
                                const v = e.target.value;
                                setSelectedLines(prev => {
                                  const next = { ...prev };
                                  if (v === "") {
                                    delete next[it.part_number];
                                    setSelectedSerials(prevSerials => {
                                      const nextSerials = { ...prevSerials };
                                      delete nextSerials[it.part_number];
                                      return nextSerials;
                                    });
                                  } else {
                                    next[it.part_number] = v;
                                  }
                                  return next;
                                });
                              }}
                              placeholder="0"
                            />
                            <div className="text-xs text-muted-foreground">Avail: {it.quantity ?? 0}</div>
                            {it.isSerialized && selectedLines[it.part_number] && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-6 text-xs px-2"
                                onClick={() => {
                                  setCurrentPartForSerial(it.part_number);
                                  setSerialModalOpen(true);
                                }}
                              >
                                Serials ({selectedSerials[it.part_number]?.length || 0}/{selectedLines[it.part_number]})
                              </Button>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right py-2">
                          <Button
                            variant={selectedLines[it.part_number] ? "default" : "outline"}
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => {
                              setSelectedLines(prev => {
                                const next = { ...prev };
                                if (next[it.part_number]) {
                                  delete next[it.part_number];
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
                      <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                        No items match your search.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="mt-2 pt-2 border-t flex items-center justify-between gap-2">
              <div className="text-xs text-muted-foreground">
                {totalItems > 0 ? `Showing ${startIndex + 1}-${endIndex} of ${totalItems}` : ""}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={!hasPrev} onClick={() => setPage(p => Math.max(0, p - 1))}>Prev</Button>
                <Button variant="outline" size="sm" disabled={!hasNext} onClick={() => setPage(p => (hasNext ? p + 1 : p))}>Next</Button>
                <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>Cancel</Button>
                <Button size="sm" disabled={!canContinue} onClick={async () => {
                try {
                  setError(null);
                  setBusy(true);
                  const supabase = await createClient();
                  // Validate all selected lines against latest stock
                  const entries = Object.entries(selectedLines).filter(([, v]) => String(v).trim() !== "");
                  // Fetch all selected items quantities in one go - filter by project_code to get correct items
                  const parts = entries.map(([p]) => p);
                  const { data: stockRows, error: stockErr } = await supabase
                    .from("items")
                    .select("id, part_number, quantity")
                    .in("part_number", parts)
                    .eq("project_code", Number(projectCode));
                  if (stockErr) throw stockErr;
                  const stockByPart: Record<string, { quantity: number; id: number }> = Object.fromEntries(
                    (stockRows as Array<{ id: number; part_number: string; quantity: number | null }> || []).map((r) => [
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

                  // Create issue header
                  const today = new Date().toISOString().slice(0, 10);
                  const { data: headerRows, error: hdrErr } = await supabase
                    .from("issues_headers")
                    .insert({
                      project_code: Number(projectCode),
                      issue_date: today,
                      ogp_number: ogpNumber.trim() || null,
                      dc_number: dcNumber.trim() || null,
                      so_number: soNumber.trim() || null,
                      notes: notes.trim() || null,
                    })
                    .select("issue_id")
                    .limit(1);
                  if (hdrErr) throw hdrErr;
                  const headerId = headerRows?.[0]?.issue_id as number | undefined;
                  if (!headerId) throw new Error("Failed to create issue header");

                  // Use item IDs from stock validation query (already filtered by project_code)
                  const partToItemId: Record<string, number> = Object.fromEntries(
                    Object.entries(stockByPart).map(([part, data]) => [part, data.id])
                  );

                  // Create issue lines using item_id and get their IDs
                  const lineRows = entries.map(([part, qtyStr]) => ({
                    issue_id: headerId,
                    item_id: partToItemId[part],
                    quantity: Number(qtyStr),
                  }));
                  const { data: insertedLines, error: linesErr } = await supabase
                    .from("issues_lines")
                    .insert(lineRows)
                    .select("issue_line_id, item_id");
                  if (linesErr) throw linesErr;

                  // Decrement stock for each line (re-read current values to avoid stale data)
                  for (const { item_id, quantity } of lineRows) {
                    const { data: freshItem, error: readErr } = await supabase
                      .from("items")
                      .select("quantity, part_number")
                      .eq("id", item_id)
                      .single();
                    if (readErr) throw readErr;

                    const currentQty = freshItem.quantity ?? 0;
                    if (currentQty < quantity) {
                      throw new Error(`Insufficient stock for ${freshItem.part_number}. Available: ${currentQty}, Requested: ${quantity}. Stock may have changed.`);
                    }
                    const newQty = currentQty - quantity;
                    const { error: updErr } = await supabase
                      .from("items")
                      .update({ quantity: newQty })
                      .eq("id", item_id);
                    if (updErr) throw updErr;
                  }

                  // Save serial selections for serialized items
                  for (const insertedLine of insertedLines || []) {
                    // Find the part_number for this item_id
                    const partNumber = Object.keys(partToItemId).find(key => partToItemId[key] === insertedLine.item_id);
                    const selectedSerialIds = partNumber ? selectedSerials[partNumber] : undefined;
                    if (selectedSerialIds && selectedSerialIds.length > 0) {
                      const serialSelections = selectedSerialIds.map(serialId => ({
                        issue_line_id: insertedLine.issue_line_id,
                        serial_id: serialId,
                      }));
                      const { error: serialErr } = await supabase
                        .from("issue_serials")
                        .insert(serialSelections);
                      if (serialErr) throw serialErr;
                    }
                  }

                  onIssueAdded?.();
                  setBusy(false);
                  onClose();
                } catch (e: unknown) {
                  setError(e instanceof Error ? e.message : "Failed to save issue");
                  setBusy(false);
                }
              }}>Save Issue</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <SerialSelectionModal
        open={serialModalOpen}
        onClose={() => {
          setSerialModalOpen(false);
          setCurrentPartForSerial("");
        }}
        onConfirm={(selectedSerialIds) => {
          setSelectedSerials(prev => ({
            ...prev,
            [currentPartForSerial]: selectedSerialIds,
          }));
        }}
        partNumber={currentPartForSerial}
        projectCode={projectCode}
        requiredQuantity={Number(selectedLines[currentPartForSerial]) || 0}
        alreadySelected={selectedSerials[currentPartForSerial] || []}
      />
    </div>
  );
}

export default AddIssueModal;


