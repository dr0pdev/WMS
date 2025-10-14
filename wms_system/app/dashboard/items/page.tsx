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

type Item = {
  part_number: string;
  description: string;
  uom: string;
  quantity: number;
  item_groups: {
    name: string;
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
  const [filterUom, setFilterUom] = useState("");
  const [filterQtyMin, setFilterQtyMin] = useState("");
  const [filterQtyMax, setFilterQtyMax] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [itemGroups, setItemGroups] = useState<{ item_group_id: number; name: string }[]>([]);
  const [projects, setProjects] = useState<{ project_code: string; project_name: string }[]>([]);
  const [bulkUom, setBulkUom] = useState("");
  const [bulkProjectCode, setBulkProjectCode] = useState("");
  const [bulkItemGroupName, setBulkItemGroupName] = useState("");
  const [qtyValue, setQtyValue] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [quantityEdits, setQuantityEdits] = useState<Record<string, string>>({});

  const fetchItems = async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();
      
      const { data, error } = await supabase
        .from("items")
        .select(`
          part_number,
          description,
          uom,
          quantity,
          item_group_id,
          item_groups!item_group_id (
            name
          )
        `)
        .order("part_number", { ascending: true });

      if (error) {
        throw error;
      }

      setItems((data || []) as unknown as Item[]);
    } catch (err: any) {
      setError(err.message || "Failed to load items");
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
        supabase.from("item_groups").select("item_group_id, name").order("name", { ascending: true }),
        supabase.from("Projects").select("project_code, project_name").order("project_name", { ascending: true })
      ]);
      if (!cancelled) {
        setItemGroups((grpRes.data as any) || []);
        setProjects((projRes.data as any) || []);
      }
    })();
    return () => { cancelled = true; };
  }, [showBulkModal]);

  useEffect(() => {
    // Initialize quantity edit values from loaded items when opening modal or when items refresh
    if (!showBulkModal) return;
    const next: Record<string, string> = {};
    for (const it of items) {
      next[it.part_number] = String(it.quantity ?? 0);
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
            <ItemsTable data={items} loading={loading} />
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
                    <TabsTrigger value="actions">Actions</TabsTrigger>
                    <TabsTrigger value="review">Review</TabsTrigger>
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
                                    .filter((it) => (it as any).project_code ? String((it as any).project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === "")
                                    .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                                    .filter((it) => {
                                      const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                                      const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                                      return it.quantity >= min && it.quantity <= max;
                                    });
                                  if (filtered.length === 0) return false;
                                  return filtered.every((it) => selected[it.part_number]);
                                })()}
                                onCheckedChange={(val) => {
                                  const isChecked = Boolean(val);
                                  const filtered = items
                                    .filter((it) => it.part_number.toLowerCase().includes(filterPart.toLowerCase()))
                                    .filter((it) => it.description.toLowerCase().includes(filterDesc.toLowerCase()))
                                    .filter((it) => (it.item_groups?.name || "").toLowerCase().includes(filterGroup.toLowerCase()))
                                    .filter((it) => (it as any).project_code ? String((it as any).project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === "")
                                    .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                                    .filter((it) => {
                                      const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                                      const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                                      return it.quantity >= min && it.quantity <= max;
                                    });
                                  setSelected((prev) => {
                                    const next = { ...prev } as Record<string, boolean>;
                                    filtered.forEach((it) => { next[it.part_number] = isChecked; });
                                    return next;
                                  });
                                }}
                              />
                            </TableHead>
                            <TableHead>Part Number</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>UOM</TableHead>
                            <TableHead>Item Group</TableHead>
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
                              (it as any).project_code ? String((it as any).project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === ""
                            )
                            .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                            .filter((it) => {
                              const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                              const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                              return it.quantity >= min && it.quantity <= max;
                            })
                            .map((it) => (
                              <TableRow key={it.part_number}>
                                <TableCell className="w-10">
                                  <Checkbox
                                    checked={!!selected[it.part_number]}
                                    onCheckedChange={(val) => setSelected((prev) => ({ ...prev, [it.part_number]: Boolean(val) }))}
                                  />
                                </TableCell>
                                <TableCell className="font-medium">{it.part_number}</TableCell>
                                <TableCell>{it.description}</TableCell>
                                <TableCell>{it.uom}</TableCell>
                                <TableCell>{it.item_groups?.name || ""}</TableCell>
                                <TableCell>{(it as any).project_code || ""}</TableCell>
                                <TableCell className="text-right">
                                  <Input
                                    type="number"
                                    min={0}
                                    className="w-24 ml-auto"
                                    value={quantityEdits[it.part_number] ?? String(it.quantity)}
                                    onChange={(e) => {
                                      const value = e.target.value;
                                      setQuantityEdits((prev) => ({ ...prev, [it.part_number]: value }));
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
                                  .filter((it) => (it as any).project_code ? String((it as any).project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === "")
                                  .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                                  .filter((it) => {
                                    const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                                    const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                                    return it.quantity >= min && it.quantity <= max;
                                  });
                                const targets = filtered.filter((it) => selected[it.part_number]).length
                                  ? filtered.filter((it) => selected[it.part_number])
                                  : filtered;
                                if (targets.length === 0) return;
                                const supabase = await createClient();
                                const updatePayload: Record<string, any> = {};
                                if (bulkUom.trim()) updatePayload.uom = bulkUom.trim();
                                if (bulkProjectCode) updatePayload.project_code = bulkProjectCode;
                                if (bulkItemGroupName) {
                                  const g = itemGroups.find((x) => x.name === bulkItemGroupName);
                                  if (!g) { setBulkError("Select a valid item group"); return; }
                                  updatePayload.item_group_id = g.item_group_id;
                                }
                                if (Object.keys(updatePayload).length === 0) { setBulkError("Choose at least one field to set"); return; }
                                setBulkBusy(true);
                                const partNumbers = targets.map((t) => t.part_number);
                                const { error: updError } = await supabase
                                  .from("items")
                                  .update(updatePayload)
                                  .in("part_number", partNumbers);
                                if (updError) { setBulkError(updError.message || "Failed to apply changes"); setBulkBusy(false); return; }
                                await fetchItems();
                                setBulkBusy(false);
                              } catch (e: any) {
                                setBulkError(e?.message || "Unexpected error");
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
                                .filter((it) => (it as any).project_code ? String((it as any).project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === "")
                                .filter((it) => it.uom.toLowerCase().includes(filterUom.toLowerCase()))
                                .filter((it) => {
                                  const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
                                  const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
                                  return it.quantity >= min && it.quantity <= max;
                                });
                              const targets = filtered.filter((it) => selected[it.part_number]).length
                                ? filtered.filter((it) => selected[it.part_number])
                                : filtered;
                              const updates = targets
                                .map((t) => ({
                                  part_number: t.part_number,
                                  newQtyStr: quantityEdits[t.part_number],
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
                                  supabase.from("items").update({ quantity: Number(u.newQtyStr) }).eq("part_number", u.part_number)
                                )
                              );
                              await fetchItems();
                            } catch (e: any) {
                              setBulkError(e?.message || "Failed to save quantities");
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
                  <div className="mx-auto max-w-3xl h-full">
                    <div className="rounded-md border h-full p-4 text-sm text-muted-foreground">
                      Configure bulk actions here.
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="review" className="h-[calc(100%-2.75rem)]">
                  <div className="mx-auto max-w-3xl h-full">
                    <div className="rounded-md border h-full p-4 text-sm text-muted-foreground">
                      Review changes before applying.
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

