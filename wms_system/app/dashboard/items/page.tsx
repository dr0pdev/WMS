"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { AddItemModal } from "@/components/add-item-modal";
import { ItemsTable } from "@/components/items-table";
import { createClient } from "@/lib/supabase/client";
import { Package } from "lucide-react";
import { toast } from "sonner";

type Item = {
  id: number;
  part_number: string;
  description: string;
  uom: string;
  quantity: number;
  project_code?: string | null;
  item_location?: string | null;
  item_groups: {
    name: string;
  } | null;
  projects: {
    project_name: string;
  } | null;
};

export default function ItemsPage() {
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterPart, setFilterPart] = useState("");
  const [filterDesc, setFilterDesc] = useState("");
  const [filterGroup, setFilterGroup] = useState("");
  const [filterProject, setFilterProject] = useState("");
  const [filterLocation, setFilterLocation] = useState("");
  const [filterUom, setFilterUom] = useState("");
  const [filterQtyMin, setFilterQtyMin] = useState("");
  const [filterQtyMax, setFilterQtyMax] = useState("");
  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [itemGroups, setItemGroups] = useState<{ item_group_id: number; name: string; is_default?: boolean | null }[]>([]);
  const [projects, setProjects] = useState<{ project_code: string; project_name: string }[]>([]);
  const [bulkUom, setBulkUom] = useState("");
  const [bulkProjectCode, setBulkProjectCode] = useState("");
  const [bulkItemGroupName, setBulkItemGroupName] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [quantityEdits, setQuantityEdits] = useState<Record<number, string>>({});
  // CSV Import state (Bulk Manage → Add Items tab)
  const [csvError, setCsvError] = useState<string | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvRows, setCsvRows] = useState<Array<{
    part_number: string;
    description: string;
    uom: string;
    quantity: number;
    item_group_name: string;
    project_code: string;
    item_location: string;
  }>>([]);
  const [importBusy, setImportBusy] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importTotal, setImportTotal] = useState(0);

  const fetchItems = async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();
      
      // Fetch all items by paginating through results (Supabase default limit is 1000)
      const allItems: Item[] = [];
      let from = 0;
      const pageSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase
          .from("items")
          .select(`
            id,
            part_number,
            description,
            uom,
            quantity,
            project_code,
            item_group_id,
            item_location,
            item_groups!item_group_id (
              name
            ),
            projects!project_code (
              project_name
            )
          `)
          .order("part_number", { ascending: true })
          .range(from, from + pageSize - 1); // range is inclusive on both ends

        if (error) {
          throw error;
        }

        if (data && data.length > 0) {
          allItems.push(...(data as unknown as Item[]));
          // If we got fewer than pageSize items, we've reached the end
          hasMore = data.length === pageSize;
          from += pageSize;
        } else {
          hasMore = false;
        }
      }

      setItems(allItems);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load items");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  useEffect(() => {
    if (!showBulkModal) return;
    let cancelled = false;
    (async () => {
      const supabase = await createClient();
      const [grpRes, projRes] = await Promise.all([
        supabase.from("item_groups").select("item_group_id, name, is_default").order("name", { ascending: true }),
        supabase.from("projects").select("project_code, project_name").order("project_name", { ascending: true })
      ]);
      if (!cancelled) {
        setItemGroups((grpRes.data as Array<{ item_group_id: number; name: string; is_default?: boolean | null }>) || []);
        setProjects((projRes.data as Array<{ project_code: string; project_name: string }>) || []);
      }
    })();
    return () => { cancelled = true; };
  }, [showBulkModal]);

  useEffect(() => {
    // Initialize quantity edit values from loaded items when opening modal or when items refresh
    if (!showBulkModal) return;
    const next: Record<number, string> = {};
    for (const it of items) {
      next[it.id] = String(it.quantity ?? 0);
    }
    setQuantityEdits(next);
  }, [showBulkModal, items]);

  const handleItemAdded = () => {
    fetchItems();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Items</h1>
          <p className="text-muted-foreground">
            Manage your inventory items and stock levels
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setShowBulkModal(true)}>
            <Package className="mr-2 h-4 w-4" />
            Bulk Manage
          </Button>
          <Button onClick={() => setShowAddModal(true)}>Add Item</Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Inventory Items</CardTitle>
        </CardHeader>
        <CardContent>
          {error ? (
            <div className="flex items-center justify-center py-8">
              <p className="text-red-600">{error}</p>
            </div>
          ) : (
            <ItemsTable data={items} loading={loading} onItemUpdated={fetchItems} />
          )}
        </CardContent>
      </Card>

      <AddItemModal 
        open={showAddModal} 
        onClose={() => setShowAddModal(false)} 
        onItemAdded={handleItemAdded}
      />

      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowBulkModal(false)} />
          <div className="relative z-10 w-full max-w-6xl h-[85vh] rounded-2xl bg-background shadow-xl">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <h2 className="text-xl font-semibold">Bulk Manage</h2>
              <Button variant="outline" size="sm" onClick={() => setShowBulkModal(false)}>Close</Button>
            </div>
            <div className="p-4 h-[calc(100%-3rem)] overflow-hidden">
              <Tabs defaultValue="items" className="h-full">
                <div className="mx-auto max-w-6xl">
                  <TabsList>
                    <TabsTrigger value="items">Items</TabsTrigger>
                    <TabsTrigger value="actions">Add Items</TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="items" className="h-[calc(100%-2.75rem)]">
                  <div className="mx-auto max-w-6xl space-y-4 h-full">
                    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2">
                <Input
                  placeholder="Filter part number"
                  value={filterPart}
                  onChange={(e) => setFilterPart(e.target.value)}
                />
                <Input
                  placeholder="Filter description"
                  value={filterDesc}
                  onChange={(e) => setFilterDesc(e.target.value)}
                />
                <Input
                  placeholder="Filter item group"
                  value={filterGroup}
                  onChange={(e) => setFilterGroup(e.target.value)}
                />
                <Input
                  placeholder="Filter project"
                  value={filterProject}
                  onChange={(e) => setFilterProject(e.target.value)}
                />
                <Input
                  placeholder="Filter location"
                  value={filterLocation}
                  onChange={(e) => setFilterLocation(e.target.value)}
                />
                <Input
                  placeholder="Filter UOM"
                  value={filterUom}
                  onChange={(e) => setFilterUom(e.target.value)}
                />
                <div className="flex gap-2">
                  <Input
                    type="number"
                    placeholder="Qty min"
                    value={filterQtyMin}
                    onChange={(e) => setFilterQtyMin(e.target.value)}
                  />
                  <Input
                    type="number"
                    placeholder="Qty max"
                    value={filterQtyMax}
                    onChange={(e) => setFilterQtyMax(e.target.value)}
                  />
                </div>
                    </div>

                    {/* Filtered items computed inline for reuse */}
                    {(() => null)()}
                    <div className="rounded-md border h-[calc(100%-13rem)] overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-10">
                              <Checkbox
                                checked={(() => {
                                  const filtered = items
                                    .filter((it) => it.part_number.toLowerCase().includes(filterPart.toLowerCase()))
                                    .filter((it) => it.description.toLowerCase().includes(filterDesc.toLowerCase()))
                                    .filter((it) => (it.item_groups?.name || "").toLowerCase().includes(filterGroup.toLowerCase()))
                                    .filter((it) => it.project_code ? String(it.project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === "")
                                    .filter((it) => (it.item_location || "").toLowerCase().includes(filterLocation.toLowerCase()))
                                    .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                                    .filter((it) => {
                                      const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                                      const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                                      return it.quantity >= min && it.quantity <= max;
                                    });
                                  if (filtered.length === 0) return false;
                                  return filtered.every((it) => selected[it.id]);
                                })()}
                                onCheckedChange={(val) => {
                                  const isChecked = Boolean(val);
                                  const filtered = items
                                    .filter((it) => it.part_number.toLowerCase().includes(filterPart.toLowerCase()))
                                    .filter((it) => it.description.toLowerCase().includes(filterDesc.toLowerCase()))
                                    .filter((it) => (it.item_groups?.name || "").toLowerCase().includes(filterGroup.toLowerCase()))
                                    .filter((it) => it.project_code ? String(it.project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === "")
                                    .filter((it) => (it.item_location || "").toLowerCase().includes(filterLocation.toLowerCase()))
                                    .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                                    .filter((it) => {
                                      const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                                      const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                                      return it.quantity >= min && it.quantity <= max;
                                    });
                                  setSelected((prev) => {
                                    const next = { ...prev } as Record<number, boolean>;
                                    filtered.forEach((it) => { next[it.id] = isChecked; });
                                    return next;
                                  });
                                }}
                              />
                            </TableHead>
                            <TableHead>Part Number</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>UOM</TableHead>
                            <TableHead>Item Group</TableHead>
                            <TableHead>Location</TableHead>
                            <TableHead>Project</TableHead>
                            <TableHead className="text-right">Qty</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {items
                            .filter((it) =>
                              it.part_number.toLowerCase().includes(filterPart.toLowerCase())
                            )
                            .filter((it) =>
                              it.description.toLowerCase().includes(filterDesc.toLowerCase())
                            )
                            .filter((it) =>
                              (it.item_groups?.name || "").toLowerCase().includes(filterGroup.toLowerCase())
                            )
                            .filter((it) =>
                              it.project_code ? String(it.project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === ""
                            )
                            .filter((it) => (it.item_location || "").toLowerCase().includes(filterLocation.toLowerCase()))
                            .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                            .filter((it) => {
                              const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                              const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                              return it.quantity >= min && it.quantity <= max;
                            })
                            .map((it) => (
                              <TableRow key={it.id}>
                                <TableCell className="w-10">
                                  <Checkbox
                                    checked={!!selected[it.id]}
                                    onCheckedChange={(val) => setSelected((prev) => ({ ...prev, [it.id]: Boolean(val) }))}
                                  />
                                </TableCell>
                                <TableCell className="font-medium">{it.part_number}</TableCell>
                                <TableCell>{it.description}</TableCell>
                                <TableCell>{it.uom}</TableCell>
                                <TableCell>{it.item_groups?.name || ""}</TableCell>
                                <TableCell>{it.item_location || ""}</TableCell>
                                <TableCell>{it.project_code || ""}</TableCell>
                                <TableCell className="text-right">
                                  <Input
                                    type="number"
                                    min={0}
                                    className="w-24 ml-auto"
                                    value={quantityEdits[it.id] ?? String(it.quantity)}
                                    onChange={(e) => {
                                      const value = e.target.value;
                                      setQuantityEdits((prev) => ({ ...prev, [it.id]: value }));
                                    }}
                                  />
                                </TableCell>
                              </TableRow>
                            ))}
                          {items.length === 0 && (
                            <TableRow>
                              <TableCell colSpan={7} className="h-24 text-center">No items found.</TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Bulk actions bar */}
                    <div className="mx-auto max-w-6xl space-y-3">
                      {bulkError && (
                        <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{bulkError}</div>
                      )}
                      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full md:max-w-2xl">
                          <select
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={bulkItemGroupName}
                            onChange={(e) => setBulkItemGroupName(e.target.value)}
                          >
                            <option value="">Set Item Group…</option>
                            {itemGroups.map((g) => (
                              <option key={g.item_group_id} value={g.name}>{g.name}</option>
                            ))}
                          </select>
                          <select
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={bulkProjectCode}
                            onChange={(e) => setBulkProjectCode(e.target.value)}
                          >
                            <option value="">Set Project…</option>
                            {projects.map((p) => (
                              <option key={p.project_code} value={p.project_code}>{p.project_name}</option>
                            ))}
                          </select>
                          <Input placeholder="Set UOM…" value={bulkUom} onChange={(e) => setBulkUom(e.target.value)} />
                        </div>
                        <div className="flex gap-2">
                          <Button
                            disabled={bulkBusy}
                            onClick={async () => {
                              try {
                                setBulkError(null);
                                const filtered = items
                                  .filter((it) => it.part_number.toLowerCase().includes(filterPart.toLowerCase()))
                                  .filter((it) => it.description.toLowerCase().includes(filterDesc.toLowerCase()))
                                  .filter((it) => (it.item_groups?.name || "").toLowerCase().includes(filterGroup.toLowerCase()))
                                  .filter((it) => it.project_code ? String(it.project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === "")
                                  .filter((it) => (it.item_location || "").toLowerCase().includes(filterLocation.toLowerCase()))
                                  .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                                  .filter((it) => {
                                    const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                                    const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                                    return it.quantity >= min && it.quantity <= max;
                                  });
                                const targets = filtered.filter((it) => selected[it.id]).length
                                  ? filtered.filter((it) => selected[it.id])
                                  : filtered;
                                if (targets.length === 0) return;
                                const supabase = await createClient();
                                const updatePayload: Record<string, string | number> = {};
                                if (bulkUom.trim()) updatePayload.uom = bulkUom.trim();
                                if (bulkProjectCode) updatePayload.project_code = bulkProjectCode;
                                if (bulkItemGroupName) {
                                  const g = itemGroups.find((x) => x.name === bulkItemGroupName);
                                  if (!g) { setBulkError("Select a valid item group"); return; }
                                  updatePayload.item_group_id = g.item_group_id;
                                }
                                if (Object.keys(updatePayload).length === 0) { setBulkError("Choose at least one field to set"); return; }
                                setBulkBusy(true);
                                const itemIds = targets.map((t) => t.id);
                                const { error: updError } = await supabase
                                  .from("items")
                                  .update(updatePayload)
                                  .in("id", itemIds);
                                if (updError) { setBulkError(updError.message || "Failed to apply changes"); setBulkBusy(false); toast.error(updError.message || "Failed to apply changes"); return; }
                                await fetchItems();
                                toast.success("Bulk field updates applied");
                                setBulkBusy(false);
                              } catch (e: unknown) {
                                setBulkError(e instanceof Error ? e.message : "Unexpected error");
                                toast.error(e instanceof Error ? e.message : "Unexpected error");
                                setBulkBusy(false);
                              }
                            }}
                          >
                            Apply Fields to Selected/Filtered
                          </Button>
                        </div>
                      </div>
                      <div className="flex items-center justify-end">
                        <Button
                          disabled={bulkBusy}
                          onClick={async () => {
                            try {
                              setBulkError(null);
                              setBulkBusy(true);
                              const filtered = items
                                .filter((it) => it.part_number.toLowerCase().includes(filterPart.toLowerCase()))
                                .filter((it) => it.description.toLowerCase().includes(filterDesc.toLowerCase()))
                                .filter((it) => (it.item_groups?.name || "").toLowerCase().includes(filterGroup.toLowerCase()))
                                .filter((it) => it.project_code ? String(it.project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === "")
                                .filter((it) => (it.item_location || "").toLowerCase().includes(filterLocation.toLowerCase()))
                                .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                                .filter((it) => {
                                  const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                                  const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                                  return it.quantity >= min && it.quantity <= max;
                                });
                              const targets = filtered.filter((it) => selected[it.id]).length
                                ? filtered.filter((it) => selected[it.id])
                                : filtered;
                              const updates = targets
                                .map((t) => ({
                                  id: t.id,
                                  part_number: t.part_number,
                                  newQtyStr: quantityEdits[t.id],
                                  currentQty: t.quantity,
                                }))
                                .filter((u) => u.newQtyStr !== undefined && u.newQtyStr !== null && String(u.currentQty) !== String(u.newQtyStr));
                              if (updates.length === 0) { setBulkBusy(false); return; }
                              // Validate all
                              for (const u of updates) {
                                const v = Number(u.newQtyStr);
                                if (Number.isNaN(v) || v < 0) {
                                  setBulkError("Quantities must be non-negative numbers");
                                  setBulkBusy(false);
                                  return;
                                }
                              }
                              const supabase = await createClient();
                              await Promise.all(
                                updates.map((u) =>
                                  supabase.from("items").update({ quantity: Number(u.newQtyStr) }).eq("id", u.id)
                                )
                              );
                              await fetchItems();
                              toast.success("Quantities saved");
                            } catch (e: unknown) {
                              setBulkError(e instanceof Error ? e.message : "Failed to save quantities");
                              toast.error(e instanceof Error ? e.message : "Failed to save quantities");
                            } finally {
                              setBulkBusy(false);
                            }
                          }}
                        >
                          Save Quantity Changes
                        </Button>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="actions" className="h-[calc(100%-2.75rem)]">
                  <div className="mx-auto max-w-6xl h-full">
                    <div className="rounded-md border h-full p-4 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold">Import Items from CSV</h3>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            onClick={() => {
                              setCsvError(null);
                              setCsvRows([]);
                            }}
                          >
                            Clear
                          </Button>
                          <Button asChild disabled={csvBusy}>
                            <label className="cursor-pointer">
                              {csvBusy ? "Parsing..." : "Import CSV"}
                              <input
                                type="file"
                                accept=".csv,text/csv"
                                className="hidden"
                                onChange={async (e) => {
                                  try {
                                    setCsvError(null);
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    setCsvBusy(true);
                                    const text = await file.text();
                                    toast.info("Parsing CSV...");
                                    
                                    // Simple CSV parse
                                    const rows: string[][] = [];
                                    let cur = "";
                                    let inQuotes = false;
                                    let row: string[] = [];
                                    
                                    for (const ch of text) {
                                      if (ch === '"') {
                                        if (inQuotes && cur.endsWith('"')) {
                                          cur = cur.slice(0, -1) + '"';
                                        }
                                        inQuotes = !inQuotes;
                                        cur += '"';
                                      } else if (ch === ',' && !inQuotes) {
                                        row.push(cur);
                                        cur = "";
                                      } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
                                        if (cur !== "" || row.length > 0) {
                                          row.push(cur);
                                          rows.push(row);
                                          row = [];
                                        }
                                        cur = "";
                                      } else {
                                        cur += ch;
                                      }
                                    }
                                    if (cur.length > 0 || row.length > 0) {
                                      row.push(cur);
                                      rows.push(row);
                                    }

                                    // Normalize: trim quotes and spaces
                                    const normalized = rows
                                      .map((r) => r.map((c) => {
                                        let s = c.trim();
                                        if (s.startsWith('"') && s.endsWith('"')) {
                                          s = s.slice(1, -1).replace(/""/g, '"');
                                        }
                                        return s;
                                      }))
                                      .filter((r) => r.some((c) => c !== ""));

                                    if (normalized.length === 0) { 
                                      setCsvError("CSV appears to be empty"); 
                                      setCsvBusy(false); 
                                      return; 
                                    }
                                    
                                    const header = normalized[0];
                                    const rowsOnly = normalized.slice(1);
                                    
                                    // Check for required columns
                                    const required = ["part_number", "description", "uom", "quantity"];
                                    const missing = required.filter((h) => !header.includes(h));
                                    if (missing.length) { 
                                      setCsvError(`Missing required column(s): ${missing.join(', ')}`); 
                                      setCsvBusy(false); 
                                      return; 
                                    }

                                    const headerIndex: Record<string, number> = Object.fromEntries(
                                      header.map((h, idx) => [h, idx])
                                    );
                                    
                                    const mapped = rowsOnly.map((r, idx) => {
                                      const partNumber = r[headerIndex["part_number"]] ?? "";
                                      const description = r[headerIndex["description"]] ?? "";
                                      const uom = r[headerIndex["uom"]] ?? "";
                                      const quantity = Number(r[headerIndex["quantity"]] ?? "0") || 0;
                                      const itemGroupName = r[headerIndex["item_group"]] ?? r[headerIndex["item_group_name"]] ?? "";
                                      const projectCode = r[headerIndex["project_code"]] ?? "";
                                      const itemLocation = r[headerIndex["item_location"]] ?? r[headerIndex["location"]] ?? "";
                                      
                                      return {
                                        part_number: partNumber,
                                        description: description,
                                        uom: uom,
                                        quantity: quantity,
                                        item_group_name: itemGroupName,
                                        project_code: projectCode,
                                        item_location: itemLocation,
                                        row_index: idx + 2 // +2 because we skip header and 0-indexed
                                      };
                                    });

                                    // Validate basic fields
                                    for (const m of mapped) {
                                      if (!m.part_number || !m.description || !m.uom) { 
                                        setCsvError(`Row ${m.row_index}: Each row must have part_number, description, uom`); 
                                        setCsvBusy(false); 
                                        return; 
                                      }
                                      if (m.quantity < 0) { 
                                        setCsvError(`Row ${m.row_index}: Quantity cannot be negative`); 
                                        setCsvBusy(false); 
                                        return; 
                                      }
                                    }

                                    setCsvRows(mapped);
                                    setCsvBusy(false);
                                    toast.success(`Loaded ${mapped.length} row(s) from CSV`);
                                  } catch (err: unknown) {
                                    setCsvError(err instanceof Error ? err.message : "Failed to parse CSV");
                                    toast.error(err instanceof Error ? err.message : "Failed to parse CSV");
                                    setCsvBusy(false);
                                  }
                                }}
                              />
                            </label>
                          </Button>
                        </div>
                      </div>

                      {csvError && (
                        <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{csvError}</div>
                      )}

                      {/* Preview table */}
                      <div className="rounded-md border h-[calc(100%-8rem)] overflow-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Part Number</TableHead>
                              <TableHead>Description</TableHead>
                              <TableHead>UOM</TableHead>
                              <TableHead>Item Group</TableHead>
                              <TableHead>Location</TableHead>
                              <TableHead>Project Code</TableHead>
                              <TableHead className="text-right">Quantity</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {csvRows.length ? (
                              csvRows.map((it, idx) => (
                                <TableRow key={idx}>
                                  <TableCell className="font-medium">{it.part_number}</TableCell>
                                  <TableCell>{it.description}</TableCell>
                                  <TableCell>{it.uom}</TableCell>
                                  <TableCell>{it.item_group_name || ""}</TableCell>
                                  <TableCell>{it.item_location || ""}</TableCell>
                                  <TableCell>{it.project_code || ""}</TableCell>
                                  <TableCell className="text-right">{it.quantity}</TableCell>
                                </TableRow>
                              ))
                            ) : (
                              <TableRow>
                                <TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">
                                  No CSV loaded. Click &quot;Import CSV&quot; to select a file.
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>

                      <div className="flex items-center justify-end">
                        <Button
                          disabled={importBusy || csvRows.length === 0}
                          onClick={async () => {
                            try {
                              setCsvError(null);
                              setImportBusy(true);
                              setImportProgress(0);
                              setImportTotal(csvRows.length);
                              const supabase = await createClient();
                              
                              // Precompute item group map
                              const nameToGroupId: Record<string, number> = Object.fromEntries(
                                itemGroups.map((g) => [g.name, g.item_group_id])
                              );

                              // Validate item groups up-front (fail fast)
                              for (const row of csvRows) {
                                if (row.item_group_name && nameToGroupId[row.item_group_name] === undefined) {
                                  setCsvError(`Item group "${row.item_group_name}" not found. Please create it first.`);
                                  setImportBusy(false);
                                  toast.error(`Unknown item group: ${row.item_group_name}`);
                                  return;
                                }
                              }

                              // Build inserts array
                              const inserts = csvRows.map((row) => ({
                                part_number: row.part_number,
                                description: row.description,
                                uom: row.uom,
                                quantity: row.quantity,
                                item_group_id: row.item_group_name ? nameToGroupId[row.item_group_name] ?? null : null,
                                project_code: row.project_code || null,
                                item_location: row.item_location || null,
                              }));

                              // Batch insert for performance
                              const BATCH_SIZE = 300;
                              for (let i = 0; i < inserts.length; i += BATCH_SIZE) {
                                const batch = inserts.slice(i, i + BATCH_SIZE);
                                const { error: insertErr } = await supabase
                                  .from("items")
                                  .insert(batch);
                                if (insertErr) {
                                  if (insertErr.code === '23505') {
                                    setCsvError(`Duplicate detected in batch starting at row ${i + 1}. ${insertErr.message || ''}`.trim());
                                    toast.error("Duplicate items detected during import");
                                  } else {
                                    setCsvError(insertErr.message || "Failed to insert items");
                                    toast.error(insertErr.message || "Failed to insert items");
                                  }
                                  setImportBusy(false);
                                  return;
                                }
                                setImportProgress((prev) => prev + batch.length);
                                toast.message(`Imported ${Math.min(i + BATCH_SIZE, inserts.length)} / ${inserts.length}`);
                              }

                              // Clear and refresh
                              setCsvRows([]);
                              await fetchItems();
                              setImportBusy(false);
                              setImportProgress(0);
                              setImportTotal(0);
                              toast.success("CSV import completed");
                            } catch (e: unknown) {
                              setCsvError(e instanceof Error ? e.message : "Unexpected error");
                              setImportBusy(false);
                              setImportProgress(0);
                              setImportTotal(0);
                              toast.error(e instanceof Error ? e.message : "Unexpected error during import");
                            }
                          }}
                        >
                          {importBusy ? `Importing... ${importProgress}/${importTotal}` : "Add All Items"}
                        </Button>
                      </div>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

