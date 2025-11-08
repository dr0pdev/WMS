"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SerialSelectionModal } from "@/components/serial-selection-modal";
import { createClient } from "@/lib/supabase/client";

type AddIssueModalProps = {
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
  isSerialized?: boolean;
};

type SerialRow = {
  serial_id: number;
  serial_number: string;
  part_number: string;
};

export function AddIssueModal({ open, onClose, onIssueAdded }: AddIssueModalProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectCode, setProjectCode] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ItemRow[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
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
    setProjectCode("");
    setSearch("");
    setItems([]);
    setSelectedLines({});
    setSelectedSerials({});
    setAvailableSerials({});
    setOgpNumber("");
    setDcNumber("");
    setSoNumber("");
    setNotes("");
    setError(null);
    setPage(0);
    setSerialModalOpen(false);
    setCurrentPartForSerial("");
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
        const { data, error } = await supabase
          .from("items")
          .select("part_number, description, uom, quantity, project_code")
          .eq("project_code", Number(projectCode))
          .gt("quantity", 0)
          .order("part_number", { ascending: true });
        if (error) throw error;
        
        const itemsData = (data as Array<{ part_number: string; description: string | null; uom: string | null; quantity: number | null; project_code: number | null }> || [])
          .filter(r => (r.quantity ?? 0) > 0)
          .map((r) => ({
            part_number: r.part_number,
            description: r.description ?? null,
            uom: r.uom ?? null,
            quantity: r.quantity ?? null,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>New Issue</CardTitle>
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
                    className="h-9 w-full rounded-md border border-input bg-background px-3 pr-8 text-sm"
                    placeholder="Search or select a project"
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
                      // Delay closing to allow click events on dropdown items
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
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      tabIndex={-1}
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                  {projectDropdownOpen && filteredProjects.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg max-h-60 overflow-y-auto">
                      {filteredProjects.map(p => (
                        <div
                          key={p.project_code}
                          className="px-4 py-2 hover:bg-accent cursor-pointer border-b last:border-b-0 text-sm"
                          onMouseDown={(e) => {
                            e.preventDefault(); // Prevent input blur before click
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
                    <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg p-4 text-sm text-muted-foreground text-center">
                      No projects found
                    </div>
                  )}
                </div>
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
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
              <div className="space-y-1">
                <Label htmlFor="ogpNumber">OGP Number</Label>
                <Input
                  id="ogpNumber"
                  placeholder="Enter OGP number (optional)"
                  value={ogpNumber}
                  onChange={(e) => setOgpNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="dcNumber">DC Number</Label>
                <Input
                  id="dcNumber"
                  placeholder="Enter DC number (optional)"
                  value={dcNumber}
                  onChange={(e) => setDcNumber(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="soNumber">SO Number</Label>
                <Input
                  id="soNumber"
                  placeholder="Enter SO number (optional)"
                  value={soNumber}
                  onChange={(e) => setSoNumber(e.target.value)}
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
                    <TableHead className="w-[200px]">Part Number</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="w-[120px]">UOM</TableHead>
                    <TableHead className="w-[120px] text-right">Qty</TableHead>
                    <TableHead className="w-[140px]"></TableHead>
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
                                  // Clear serials when quantity is cleared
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
                          <div className="mt-1 text-xs text-muted-foreground">Avail: {it.quantity ?? 0}</div>
                          {it.isSerialized && selectedLines[it.part_number] && (
                            <div className="mt-1">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-6 text-xs"
                                onClick={() => {
                                  setCurrentPartForSerial(it.part_number);
                                  setSerialModalOpen(true);
                                }}
                              >
                                Select Serials ({selectedSerials[it.part_number]?.length || 0}/{selectedLines[it.part_number]})
                              </Button>
                            </div>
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
                  // Validate all selected lines against latest stock
                  const entries = Object.entries(selectedLines).filter(([, v]) => String(v).trim() !== "");
                  // Fetch all selected items quantities in one go
                  const parts = entries.map(([p]) => p);
                  const { data: stockRows, error: stockErr } = await supabase
                    .from("items")
                    .select("part_number, quantity")
                    .in("part_number", parts);
                  if (stockErr) throw stockErr;
                  const stockByPart: Record<string, number> = Object.fromEntries((stockRows as Array<{ part_number: string; quantity: number | null }> || []).map((r) => [r.part_number, r.quantity ?? 0]));
                  for (const [part, qtyStr] of entries) {
                    const need = Number(qtyStr);
                    const avail = stockByPart[part] ?? 0;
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

                  // Get item IDs for the parts being issued
                  const { data: itemsWithIds, error: itemsErr } = await supabase
                    .from("items")
                    .select("id, part_number")
                    .in("part_number", parts)
                    .eq("project_code", Number(projectCode));
                  if (itemsErr) throw itemsErr;
                  
                  const partToItemId: Record<string, number> = Object.fromEntries(
                    (itemsWithIds as Array<{ id: number; part_number: string }> || []).map((it) => [it.part_number, it.id])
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

                  // Decrement stock for each line using item_id
                  for (const { item_id, quantity } of lineRows) {
                    // Get the part_number for this item_id to look up current stock
                    const partNumber = Object.keys(partToItemId).find(key => partToItemId[key] === item_id);
                    const currentQty = partNumber ? (stockByPart[partNumber] ?? 0) : 0;
                    const newQty = Math.max(0, currentQty - quantity);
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


