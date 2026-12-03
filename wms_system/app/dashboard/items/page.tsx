"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import dynamic from "next/dynamic";
import { ItemsTable } from "@/components/items-table";
import { createClient } from "@/lib/supabase/client";
import { Package, History } from "lucide-react";
import { toast } from "sonner";
import { useDebounce } from "@/lib/hooks/useDebounce";
import { parseCSVChunked } from "@/lib/utils/csvParser";
import { logFieldChanges } from "@/lib/utils/auditLogger";

// Code splitting: Lazy load heavy modals
const AddItemModal = dynamic(() => import("@/components/add-item-modal").then(mod => ({ default: mod.AddItemModal })), {
  loading: () => <div>Loading...</div>,
  ssr: false
});

const ItemHistorySearch = dynamic(() => import("@/components/item-history-search").then(mod => ({ default: mod.ItemHistorySearch })), {
  loading: () => <div>Loading...</div>,
  ssr: false
});

type Item = {
  id: number;
  part_number: string;
  description: string;
  uom: string;
  quantity: number;
  project_code?: string | null;
  item_location?: string | null;
  temp_issued?: number;
  item_groups: {
    name: string;
  } | null;
  projects: {
    project_name: string;
    project_status?: string;
  } | null;
};

export default function ItemsPage() {
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showHistorySearch, setShowHistorySearch] = useState(false);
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
  
  // Debounce filter inputs to reduce re-renders
  const debouncedFilterPart = useDebounce(filterPart, 300);
  const debouncedFilterDesc = useDebounce(filterDesc, 300);
  const debouncedFilterGroup = useDebounce(filterGroup, 300);
  const debouncedFilterProject = useDebounce(filterProject, 300);
  const debouncedFilterLocation = useDebounce(filterLocation, 300);
  const debouncedFilterUom = useDebounce(filterUom, 300);
  const [bulkUom, setBulkUom] = useState("");
  const [bulkProjectCode, setBulkProjectCode] = useState("");
  const [bulkItemGroupName, setBulkItemGroupName] = useState("");
  const [bulkLocation, setBulkLocation] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [quantityEdits, setQuantityEdits] = useState<Record<number, string>>({});
  const [bulkQuantityReason, setBulkQuantityReason] = useState("");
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
  
  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();
      
      // Fetch all items in batches to handle large datasets
      const allItems: Item[] = [];
      let from = 0;
      const batchSize = 1000;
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
              project_name,
              project_status
            )
          `)
          .order("part_number", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + batchSize - 1);

        if (error) {
          throw error;
        }

        if (data && data.length > 0) {
          // Filter out items from inactive projects
          // Keep items with null project_code (no project assigned) and items from active projects
          const filteredData = (data as unknown as Item[]).filter((item) => {
            // If item has no project_code, include it
            if (!item.project_code) {
              return true;
            }
            // If item has a project, check if it's active
            const project = Array.isArray(item.projects) ? item.projects[0] : item.projects;
            return project?.project_status === 'ACTIVE';
          });
          
          allItems.push(...filteredData);
          hasMore = data.length === batchSize;
          from += batchSize;
        } else {
          hasMore = false;
        }
      }

      // Aggregate outstanding temporarily-issued quantities per part_number + project_code.
      // Outstanding = sum(quantity - returned_quantity), which excludes fully returned
      // lines and accounts for partial returns without needing the header status.
      const tempIssuedByKey = new Map<string, number>();
      let tempFrom = 0;
      let tempHasMore = true;
      while (tempHasMore) {
        const { data: tempLines, error: tempError } = await supabase
          .from("temp_issues_lines")
          .select("part_number, project_code, quantity, returned_quantity")
          .range(tempFrom, tempFrom + batchSize - 1);

        if (tempError) {
          throw tempError;
        }

        if (tempLines && tempLines.length > 0) {
          for (const line of tempLines as Array<{
            part_number: string | null;
            project_code: number | string | null;
            quantity: number | null;
            returned_quantity: number | null;
          }>) {
            if (!line.part_number || line.project_code == null) continue;
            const outstanding = (line.quantity ?? 0) - (line.returned_quantity ?? 0);
            if (outstanding <= 0) continue;
            const key = `${line.part_number}||${line.project_code}`;
            tempIssuedByKey.set(key, (tempIssuedByKey.get(key) ?? 0) + outstanding);
          }
          tempHasMore = tempLines.length === batchSize;
          tempFrom += batchSize;
        } else {
          tempHasMore = false;
        }
      }

      const itemsWithTempIssued = allItems.map((item) => ({
        ...item,
        temp_issued:
          item.project_code != null
            ? tempIssuedByKey.get(`${item.part_number}||${item.project_code}`) ?? 0
            : 0,
      }));

      setItems(itemsWithTempIssued);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load items");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount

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
    if (!showBulkModal) {
      // Reset bulk fields when modal closes
      setBulkUom("");
      setBulkProjectCode("");
      setBulkItemGroupName("");
      setBulkLocation("");
      setBulkError(null);
      return;
    }
    const next: Record<number, string> = {};
    for (const it of items) {
      next[it.id] = String(it.quantity ?? 0);
    }
    setQuantityEdits(next);
  }, [showBulkModal, items]);

  const handleItemAdded = useCallback(() => {
    fetchItems();
  }, [fetchItems]);

  // Helper function to get filtered items for bulk operations (reuses existing filteredItems when possible)
  const getBulkFilteredItems = useCallback(() => {
    // Use the same filter logic as filteredItems but with non-debounced values for immediate feedback
    return items.filter((item) => {
      const partMatch = !filterPart || 
        item.part_number.toLowerCase().includes(filterPart.toLowerCase());
      const descMatch = !filterDesc || 
        item.description.toLowerCase().includes(filterDesc.toLowerCase());
      const groupMatch = !filterGroup || 
        (item.item_groups?.name || "").toLowerCase().includes(filterGroup.toLowerCase());
      const projectMatch = !filterProject || 
        (item.project_code ? String(item.project_code).toLowerCase().includes(filterProject.toLowerCase()) : filterProject === "");
      const locationMatch = !filterLocation || 
        (item.item_location || "").toLowerCase().includes(filterLocation.toLowerCase());
      const uomMatch = !filterUom || 
        item.uom.toLowerCase().includes(filterUom.toLowerCase());
      
      const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
      const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
      const qtyMatch = item.quantity >= min && item.quantity <= max;
      
      return partMatch && descMatch && groupMatch && projectMatch && locationMatch && uomMatch && qtyMatch;
    });
  }, [items, filterPart, filterDesc, filterGroup, filterProject, filterLocation, filterUom, filterQtyMin, filterQtyMax]);

  // Helper function to get target items (selected if any, otherwise all filtered)
  const getBulkTargetItems = useCallback((filtered: typeof items) => {
    const selectedItems = filtered.filter((it) => selected[it.id]);
    return selectedItems.length > 0 ? selectedItems : filtered;
  }, [selected]);

  // Memoized item group lookup map for faster access
  const itemGroupMap = useMemo(() => {
    return new Map(itemGroups.map(g => [g.name, g.item_group_id]));
  }, [itemGroups]);

  // Memoized filtered items with single-pass filtering (optimized)
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const partMatch = !debouncedFilterPart || 
        item.part_number.toLowerCase().includes(debouncedFilterPart.toLowerCase());
      const descMatch = !debouncedFilterDesc || 
        item.description.toLowerCase().includes(debouncedFilterDesc.toLowerCase());
      const groupMatch = !debouncedFilterGroup || 
        (item.item_groups?.name || "").toLowerCase().includes(debouncedFilterGroup.toLowerCase());
      const projectMatch = !debouncedFilterProject || 
        (item.project_code ? String(item.project_code).toLowerCase().includes(debouncedFilterProject.toLowerCase()) : debouncedFilterProject === "");
      const locationMatch = !debouncedFilterLocation || 
        (item.item_location || "").toLowerCase().includes(debouncedFilterLocation.toLowerCase());
      const uomMatch = !debouncedFilterUom || 
        item.uom.toLowerCase().includes(debouncedFilterUom.toLowerCase());
      
      const min = filterQtyMin !== "" ? Number(filterQtyMin) : -Infinity;
      const max = filterQtyMax !== "" ? Number(filterQtyMax) : Infinity;
      const qtyMatch = item.quantity >= min && item.quantity <= max;
      
      return partMatch && descMatch && groupMatch && projectMatch && locationMatch && uomMatch && qtyMatch;
    });
  }, [
    items, 
    debouncedFilterPart, 
    debouncedFilterDesc, 
    debouncedFilterGroup, 
    debouncedFilterProject, 
    debouncedFilterLocation, 
    debouncedFilterUom, 
    filterQtyMin, 
    filterQtyMax
  ]);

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
          <Button variant="outline" onClick={() => setShowHistorySearch(true)}>
            <History className="mr-2 h-4 w-4" />
            Item History
          </Button>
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
            <>
              <ItemsTable 
                data={items} 
                loading={loading} 
                onItemUpdated={() => fetchItems()} 
              />
            </>
          )}
        </CardContent>
      </Card>

      <AddItemModal 
        open={showAddModal} 
        onClose={() => setShowAddModal(false)} 
        onItemAdded={handleItemAdded}
      />

      <ItemHistorySearch
        open={showHistorySearch}
        onClose={() => setShowHistorySearch(false)}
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
                                checked={filteredItems.length === 0 ? false : filteredItems.every((it) => selected[it.id])}
                                onCheckedChange={(val) => {
                                  const isChecked = Boolean(val);
                                  setSelected((prev) => {
                                    const next = { ...prev } as Record<number, boolean>;
                                    filteredItems.forEach((it) => { next[it.id] = isChecked; });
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
                          {filteredItems.map((it) => (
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
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 w-full md:max-w-4xl">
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
                          <Input placeholder="Set Location…" value={bulkLocation} onChange={(e) => setBulkLocation(e.target.value)} />
                        </div>
                        <div className="flex gap-2">
                          <Button
                            disabled={bulkBusy}
                            onClick={async () => {
                              try {
                                setBulkError(null);
                                
                                // Get filtered and target items using helper functions
                                const filtered = getBulkFilteredItems();
                                const targets = getBulkTargetItems(filtered);
                                
                                if (targets.length === 0) {
                                  setBulkError("No items selected or filtered");
                                  return;
                                }

                                // Build update payload efficiently
                                const updatePayload: Record<string, string | number | null> = {};
                                const bulkUomTrimmed = bulkUom.trim();
                                const bulkLocationTrimmed = bulkLocation.trim();
                                
                                if (bulkUomTrimmed) updatePayload.uom = bulkUomTrimmed;
                                if (bulkProjectCode) updatePayload.project_code = bulkProjectCode;
                                if (bulkLocationTrimmed) updatePayload.item_location = bulkLocationTrimmed;
                                if (bulkItemGroupName) {
                                  const itemGroupId = itemGroupMap.get(bulkItemGroupName);
                                  if (itemGroupId === undefined) {
                                    setBulkError("Select a valid item group");
                                    return;
                                  }
                                  updatePayload.item_group_id = itemGroupId;
                                }
                                
                                if (Object.keys(updatePayload).length === 0) {
                                  setBulkError("Choose at least one field to set");
                                  return;
                                }

                                setBulkBusy(true);
                                const supabase = await createClient();
                                const itemIds = targets.map((t) => t.id);
                                
                                const { error: updError } = await supabase
                                  .from("items")
                                  .update(updatePayload)
                                  .in("id", itemIds);
                                
                                if (updError) {
                                  setBulkError(updError.message || "Failed to apply changes");
                                  toast.error(updError.message || "Failed to apply changes");
                                  setBulkBusy(false);
                                  return;
                                }
                                
                                await fetchItems();
                                toast.success("Bulk field updates applied");
                                
                                // Clear bulk fields after successful update
                                setBulkUom("");
                                setBulkProjectCode("");
                                setBulkItemGroupName("");
                                setBulkLocation("");
                                setBulkBusy(false);
                              } catch (e: unknown) {
                                const errorMessage = e instanceof Error ? e.message : "Unexpected error";
                                setBulkError(errorMessage);
                                toast.error(errorMessage);
                                setBulkBusy(false);
                              }
                            }}
                          >
                            Apply Fields to Selected/Filtered
                          </Button>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
                        <Input
                          placeholder="Reason / notes for quantity changes (optional)..."
                          value={bulkQuantityReason}
                          onChange={(e) => setBulkQuantityReason(e.target.value)}
                          className="sm:max-w-md"
                        />
                        <Button
                          disabled={bulkBusy}
                          onClick={async () => {
                            try {
                              setBulkError(null);
                              setBulkBusy(true);
                              
                              // Get filtered and target items using helper functions
                              const filtered = getBulkFilteredItems();
                              const targets = getBulkTargetItems(filtered);
                              
                              // Prepare updates - filter out unchanged quantities and validate
                              const validationErrors: string[] = [];
                              const updates = targets
                                .map((t) => {
                                  const newQtyStr = quantityEdits[t.id];
                                  const currentQty = t.quantity;
                                  
                                  // Skip if no change or invalid edit value
                                  if (newQtyStr === undefined || newQtyStr === null || String(currentQty) === String(newQtyStr)) {
                                    return null;
                                  }
                                  
                                  const newQty = Number(newQtyStr);
                                  
                                  // Validate quantity
                                  if (Number.isNaN(newQty) || newQty < 0) {
                                    validationErrors.push(t.part_number);
                                    return null;
                                  }
                                  
                                  return { id: t.id, oldQuantity: currentQty, quantity: newQty };
                                })
                                .filter((u): u is { id: number; oldQuantity: number; quantity: number } => u !== null);
                              
                              // Check for validation errors
                              if (validationErrors.length > 0) {
                                setBulkError(`Invalid quantities for: ${validationErrors.slice(0, 3).join(', ')}${validationErrors.length > 3 ? '...' : ''}`);
                                setBulkBusy(false);
                                return;
                              }
                              
                              if (updates.length === 0) {
                                toast.info("No quantity changes to save");
                                setBulkBusy(false);
                                return;
                              }
                              
                              // Batch update quantities efficiently
                              const supabase = await createClient();
                              
                              // Update items in parallel batches for better performance
                              // Limit concurrency to avoid overwhelming the database
                              const BATCH_SIZE = 50;
                              const batches: Array<typeof updates> = [];
                              for (let i = 0; i < updates.length; i += BATCH_SIZE) {
                                batches.push(updates.slice(i, i + BATCH_SIZE));
                              }
                              
                              // Process batches sequentially, items within batch in parallel
                              for (const batch of batches) {
                                const results = await Promise.all(
                                  batch.map((u) =>
                                    supabase.from("items").update({ quantity: u.quantity }).eq("id", u.id)
                                  )
                                );
                                
                                // Check for errors
                                const errors = results.filter(r => r.error);
                                if (errors.length > 0) {
                                  throw errors[0].error;
                                }
                              }

                              // Log manual bulk quantity adjustments to audit log
                              const reasonNote = bulkQuantityReason.trim() || "Manual quantity adjustment via Bulk Manage";
                              await logFieldChanges(
                                updates.map((u) => ({
                                  document_type: "ITEM",
                                  document_id: u.id,
                                  change_type: "HEADER",
                                  field_name: "quantity",
                                  old_value: String(u.oldQuantity),
                                  new_value: String(u.quantity),
                                  notes: reasonNote,
                                }))
                              );
                              
                              setBulkQuantityReason("");
                              setQuantityEdits({});
                              await fetchItems();
                              toast.success(`Quantities updated for ${updates.length} item(s)`);
                            } catch (e: unknown) {
                              const errorMessage = e instanceof Error ? e.message : "Failed to save quantities";
                              setBulkError(errorMessage);
                              toast.error(errorMessage);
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
                                    setImportProgress(0);
                                    toast.info("Parsing CSV...");
                                    
                                    // Use chunked CSV parser to prevent UI blocking
                                    const normalized = await parseCSVChunked(file, (progress) => {
                                      setImportProgress(progress);
                                    });

                                    if (normalized.length === 0) { 
                                      setCsvError("CSV appears to be empty"); 
                                      setCsvBusy(false); 
                                      return; 
                                    }
                                    
                                    const header = normalized[0];
                                    const rowsOnly = normalized.slice(1);
                                    
                                    // Normalize headers for case-insensitive matching
                                    const normalizedHeaders = header.map((h: string) => h.toLowerCase().trim());
                                    
                                    // Check for required columns (case-insensitive)
                                    const requiredColumns = [
                                      { names: ["part_number", "partnumber", "part number"], display: "part_number" },
                                      { names: ["description", "desc"], display: "description" },
                                      { names: ["uom", "unit", "unit_of_measurement", "unit of measurement"], display: "uom" },
                                      { names: ["quantity", "qty", "qty."], display: "quantity" }
                                    ];
                                    const missing = requiredColumns.filter((req) => 
                                      !req.names.some(name => normalizedHeaders.includes(name))
                                    );
                                    if (missing.length) { 
                                      setCsvError(`Missing required column(s): ${missing.map(m => m.display).join(', ')}`); 
                                      setCsvBusy(false); 
                                      return; 
                                    }

                                    const headerIndex: Record<string, number> = Object.fromEntries(
                                      header.map((h, idx) => [h.toLowerCase().trim(), idx])
                                    );
                                    
                                    // Helper function to find column index case-insensitively
                                    const findColumnIndex = (columnNames: string[]): number | undefined => {
                                      for (const colName of columnNames) {
                                        const idx = headerIndex[colName.toLowerCase().trim()];
                                        if (idx !== undefined) return idx;
                                      }
                                      return undefined;
                                    };
                                    
                                    const mapped = rowsOnly.map((r, idx) => {
                                      const partNumber = r[findColumnIndex(["part_number", "partnumber", "part number"]) ?? -1] ?? "";
                                      const description = r[findColumnIndex(["description", "desc"]) ?? -1] ?? "";
                                      const uom = r[findColumnIndex(["uom", "unit", "unit_of_measurement", "unit of measurement"]) ?? -1] ?? "";
                                      const quantity = Number(r[findColumnIndex(["quantity", "qty", "qty."]) ?? -1] ?? "0") || 0;
                                      const itemGroupName = r[findColumnIndex(["item_group", "item_group_name", "itemgroup", "item group", "group"]) ?? -1] ?? "";
                                      const projectCode = r[findColumnIndex(["project_code", "projectcode", "project code", "project"]) ?? -1] ?? "";
                                      const itemLocation = r[findColumnIndex(["item_location", "location", "loc", "itemlocation", "item location"]) ?? -1] ?? "";
                                      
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

