"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Search, Plus } from "lucide-react";

type CopyFromReceipt = {
  poNumber?: string;
  poType?: string;
  projectCode?: string;
  vendorId?: string;
  igpNumber?: string;
  soNumber?: string;
  notes?: string;
  lines: Array<{
    part_number: string;
    description: string;
    uom: string;
    quantity: number;
    item_group_id?: string;
    item_location?: string;
  }>;
};

type AddReceiptModalProps = {
  open: boolean;
  onClose: () => void;
  onReceiptAdded?: () => void;
  copyFrom?: CopyFromReceipt | null;
};

type LineDraft = {
  key: string; // local key
  part_number: string;
  description: string;
  uom: string;
  quantity: string; // as text
  item_group_id?: string; // item group selection
  item_location?: string; // item location
  hasSerials?: boolean;
  serialsText?: string; // newline or comma separated
};

export function AddReceiptModal({ open, onClose, onReceiptAdded, copyFrom }: AddReceiptModalProps) {
  const [poNumber, setPoNumber] = useState("");
  const [poType, setPoType] = useState("");
  const [projectCode, setProjectCode] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [igpNumber, setIgpNumber] = useState("");
  const [soNumber, setSoNumber] = useState("");
  const [notes, setNotes] = useState("");

  const [lines, setLines] = useState<LineDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<Array<{ project_code: number; project_name: string }>>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [vendors, setVendors] = useState<Array<{ vendor_id: number; vendor_name: string }>>([]);
  const [loadingVendors, setLoadingVendors] = useState(false);
  const [itemGroups, setItemGroups] = useState<Array<{ item_group_id: number; name: string; is_default?: boolean | null }>>([]);
  const [loadingItemGroups, setLoadingItemGroups] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{
    id: number;
    part_number: string;
    description: string;
    uom: string;
    item_group_id: number | null;
    item_location: string | null;
  }>>([]);
  const [searching, setSearching] = useState(false);
  const [projectSearch, setProjectSearch] = useState("");
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      // Reset search state when modal closes
      setSearchQuery("");
      setSearchResults([]);
      setSearching(false);
      setProjectSearch("");
      setProjectDropdownOpen(false);
      return;
    }

    setError(null);
    setBusy(false);

    if (copyFrom) {
      setPoNumber(copyFrom.poNumber || "");
      setPoType(copyFrom.poType || "");
      setProjectCode(copyFrom.projectCode || "");
      setVendorId(copyFrom.vendorId || "");
      setIgpNumber(copyFrom.igpNumber || "");
      setSoNumber(copyFrom.soNumber || "");
      setNotes(copyFrom.notes || "");
      setLines(
        copyFrom.lines.length > 0
          ? copyFrom.lines.map(l => ({
              key: crypto.randomUUID(),
              part_number: l.part_number,
              description: l.description,
              uom: l.uom,
              quantity: String(l.quantity),
              item_group_id: l.item_group_id || "",
              item_location: l.item_location || "",
              hasSerials: false,
              serialsText: "",
            }))
          : [{ key: crypto.randomUUID(), part_number: "", description: "", uom: "", quantity: "", item_group_id: "", item_location: "", hasSerials: false, serialsText: "" }]
      );
    } else {
      setPoNumber("");
      setPoType("");
      setProjectCode("");
      setVendorId("");
      setIgpNumber("");
      setSoNumber("");
      setNotes("");
      setLines([{ key: crypto.randomUUID(), part_number: "", description: "", uom: "", quantity: "", item_group_id: "", item_location: "", hasSerials: false, serialsText: "" }]);
    }
    
    // Load projects, vendors, and item groups when modal opens
    loadProjects();
    loadVendors();
    loadItemGroups();
  }, [open, copyFrom]);

  // Update lines with default item group after item groups are loaded
  useEffect(() => {
    if (!open || itemGroups.length === 0) return;
    const defaultGroup = itemGroups.find(g => g.is_default === true);
    if (defaultGroup) {
      setLines(prev => {
        // Only update if lines exist and first line doesn't have item_group_id set
        if (prev.length > 0 && prev[0]?.item_group_id === "") {
          return prev.map((line, idx) => 
            idx === 0 
              ? { ...line, item_group_id: String(defaultGroup.item_group_id) }
              : line
          );
        }
        return prev;
      });
    }
  }, [open, itemGroups]);

  const loadProjects = async () => {
    try {
      setLoadingProjects(true);
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("projects")
        .select("project_code, project_name, is_default")
        .order("project_name", { ascending: true });
      
      if (error) throw error;
      const projectsData = data || [];
      setProjects(projectsData);
      // Find and set the default project code
      const defaultProject = projectsData.find((p: { is_default?: boolean | null }) => p.is_default === true);
      if (defaultProject) {
        setProjectCode(String(defaultProject.project_code));
      }
    } catch (err) {
      console.error("Error loading projects:", err);
      setProjects([]);
    } finally {
      setLoadingProjects(false);
    }
  };

  const loadVendors = async () => {
    try {
      setLoadingVendors(true);
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("vendors")
        .select("vendor_id, vendor_name")
        .order("vendor_name", { ascending: true });
      
      if (error) throw error;
      setVendors(data || []);
    } catch (err) {
      console.error("Error loading vendors:", err);
      setVendors([]);
    } finally {
      setLoadingVendors(false);
    }
  };

  const loadItemGroups = async () => {
    try {
      setLoadingItemGroups(true);
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("item_groups")
        .select("item_group_id, name, is_default")
        .order("name", { ascending: true });
      
      if (error) throw error;
      setItemGroups(data || []);
    } catch (err) {
      console.error("Error loading item groups:", err);
      setItemGroups([]);
    } finally {
      setLoadingItemGroups(false);
    }
  };

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(p =>
      String(p.project_code).toLowerCase().includes(q) ||
      (p.project_name || "").toLowerCase().includes(q)
    );
  }, [projects, projectSearch]);

  const selectedProject = projects.find(p => String(p.project_code) === projectCode);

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

  const canSubmit = useMemo(() => {
    if (busy) return false;
    if (!vendorId) return false;
    // at least one valid line
    return lines.some(l => l.part_number && l.quantity !== "" && !Number.isNaN(Number(l.quantity)) && Number(l.quantity) > 0);
  }, [busy, vendorId, lines]);

  const handleAddLine = () => {
    const defaultGroup = itemGroups.find(g => g.is_default === true);
    const defaultGroupId = defaultGroup ? String(defaultGroup.item_group_id) : "";
    setLines(prev => [...prev, { key: crypto.randomUUID(), part_number: "", description: "", uom: "", quantity: "", item_group_id: defaultGroupId, item_location: "", hasSerials: false, serialsText: "" }]);
  };

  const handleRemoveLine = (key: string) => {
    setLines(prev => prev.length > 1 ? prev.filter(l => l.key !== key) : prev);
  };

  const handleSearchItems = async (query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      setSearching(true);
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("items")
        .select("id, part_number, description, uom, item_group_id, item_location")
        .ilike("part_number", `%${query.trim()}%`)
        .limit(10);
      
      if (error) throw error;
      setSearchResults(data || []);
    } catch (err) {
      console.error("Error searching items:", err);
      toast.error("Failed to search items");
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleAddItemFromSearch = (item: {
    id: number;
    part_number: string;
    description: string;
    uom: string;
    item_group_id: number | null;
    item_location: string | null;
  }) => {
    // Check if item already exists in lines
    const exists = lines.some(l => l.part_number.toUpperCase() === item.part_number.toUpperCase());
    if (exists) {
      toast.info("Item already added to receipt");
      return;
    }

    // Add item to lines with all details filled
    const newLine: LineDraft = {
      key: crypto.randomUUID(),
      part_number: item.part_number,
      description: item.description,
      uom: item.uom || "",
      quantity: "",
      item_group_id: item.item_group_id ? String(item.item_group_id) : "",
      item_location: item.item_location || "",
      hasSerials: false,
      serialsText: "",
    };
    
    setLines(prev => [...prev, newLine]);
    setSearchQuery("");
    setSearchResults([]);
    toast.success(`Added ${item.part_number} to receipt`);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-7xl">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>New Receipt</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              <div className="space-y-1">
                <Label htmlFor="poNumber">PO Number</Label>
                <Input id="poNumber" value={poNumber} onChange={(e) => setPoNumber(e.target.value)} placeholder="PO-12345" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="poType">PO Type</Label>
                <Input id="poType" value={poType} onChange={(e) => setPoType(e.target.value)} placeholder="e.g., PURCHASE" />
              </div>
              <div className="space-y-1 relative project-dropdown-container">
                <Label htmlFor="projectCode">Project</Label>
                <div className="relative">
                  <Input
                    id="projectCode"
                    className="h-9 w-full rounded-md border border-input bg-background px-3 pr-8 text-sm"
                    placeholder="Search or select a project (optional)"
                    value={projectDropdownOpen ? projectSearch : (selectedProject ? `${selectedProject.project_name} (${selectedProject.project_code})` : "")}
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
                            setProjectCode(String(p.project_code));
                            setProjectSearch("");
                            setProjectDropdownOpen(false);
                          }}
                        >
                          <div className="font-medium">{p.project_name || p.project_code}</div>
                          <div className="text-xs text-muted-foreground">Code: {p.project_code}</div>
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
                <Label htmlFor="vendorId">Vendor</Label>
                <select
                  id="vendorId"
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  disabled={loadingVendors}
                  required
                >
                  <option value="">Select a vendor (required)</option>
                  {vendors.map((vendor) => (
                    <option key={vendor.vendor_id} value={vendor.vendor_id}>
                      {vendor.vendor_name} ({vendor.vendor_id})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="igpNumber">IGP Number</Label>
                <Input id="igpNumber" value={igpNumber} onChange={(e) => setIgpNumber(e.target.value)} placeholder="optional" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="soNumber">SO Number</Label>
                <Input id="soNumber" value={soNumber} onChange={(e) => setSoNumber(e.target.value)} placeholder="optional" />
              </div>
              <div className="space-y-1 md:col-span-3">
                <Label htmlFor="notes">Notes</Label>
                <Input id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="optional" />
              </div>
            </div>

            {/* Search Items Section */}
            <div className="mb-4 space-y-2">
              <Label htmlFor="searchItem">Search Items by Part Number</Label>
              <div className="relative">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="searchItem"
                    className="pl-9 pr-10"
                    placeholder="Type part number to search..."
                    value={searchQuery}
                    onChange={(e) => {
                      const value = e.target.value;
                      setSearchQuery(value);
                      handleSearchItems(value);
                    }}
                  />
                </div>
                {searchResults.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 bg-background border rounded-md shadow-lg max-h-60 overflow-y-auto">
                    {searchResults.map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-2 hover:bg-accent cursor-pointer border-b last:border-b-0"
                        onClick={() => handleAddItemFromSearch(item)}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <div className="font-medium text-sm">{item.part_number}</div>
                            <div className="text-xs text-muted-foreground">{item.description}</div>
                            <div className="text-xs text-muted-foreground">
                              UOM: {item.uom || "N/A"} {item.item_location ? `• Location: ${item.item_location}` : ""}
                            </div>
                          </div>
                          <Plus className="h-4 w-4 text-muted-foreground" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {searching && (
                  <div className="absolute z-20 w-full mt-1 bg-background border rounded-md shadow-lg p-4 text-sm text-muted-foreground text-center">
                    Searching...
                  </div>
                )}
                {searchQuery && !searching && searchResults.length === 0 && (
                  <div className="absolute z-20 w-full mt-1 bg-background border rounded-md shadow-lg p-4 text-sm text-muted-foreground text-center">
                    No items found
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-md border max-h-[400px] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background z-10">
                  <TableRow>
                    <TableHead className="w-[200px]">Part Number</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="w-[140px]">UOM</TableHead>
                    <TableHead className="w-[160px]">Item Group</TableHead>
                    <TableHead className="w-[160px]">Location</TableHead>
                    <TableHead className="w-[140px] text-right">Quantity</TableHead>
                    <TableHead className="w-[120px] text-center">Has Serials</TableHead>
                    <TableHead className="w-[280px]">Serial Numbers</TableHead>
                    <TableHead className="w-[80px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((ln) => (
                    <TableRow key={ln.key}>
                      <TableCell>
                        <Input value={ln.part_number} onChange={(e) => setLines(prev => prev.map(l => l.key === ln.key ? { ...l, part_number: e.target.value } : l))} placeholder="e.g. PN-1001" />
                      </TableCell>
                      <TableCell>
                        <Input value={ln.description} onChange={(e) => setLines(prev => prev.map(l => l.key === ln.key ? { ...l, description: e.target.value } : l))} placeholder="description" />
                      </TableCell>
                      <TableCell>
                        <Input value={ln.uom} onChange={(e) => setLines(prev => prev.map(l => l.key === ln.key ? { ...l, uom: e.target.value } : l))} placeholder="e.g. pcs" />
                      </TableCell>
                      <TableCell>
                        <select
                          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={ln.item_group_id || ""}
                          onChange={(e) => setLines(prev => prev.map(l => l.key === ln.key ? { ...l, item_group_id: e.target.value } : l))}
                          disabled={loadingItemGroups}
                        >
                          <option value="">Select item group</option>
                          {itemGroups.map((group) => (
                            <option key={group.item_group_id} value={group.item_group_id}>
                              {group.name}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                      <TableCell>
                        <Input 
                          value={ln.item_location || ""} 
                          onChange={(e) => setLines(prev => prev.map(l => l.key === ln.key ? { ...l, item_location: e.target.value } : l))} 
                          placeholder="e.g. A1-B2-C3" 
                        />
                      </TableCell>
                      <TableCell>
                        <Input type="number" min="0" className="text-right" value={ln.quantity} onChange={(e) => setLines(prev => prev.map(l => l.key === ln.key ? { ...l, quantity: e.target.value } : l))} placeholder="0" />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox checked={!!ln.hasSerials} onCheckedChange={(val) => setLines(prev => prev.map(l => l.key === ln.key ? { ...l, hasSerials: Boolean(val) } : l))} />
                      </TableCell>
                      <TableCell>
                        {ln.hasSerials ? (
                          <textarea
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            rows={2}
                            placeholder="Enter serials separated by new lines or commas"
                            value={ln.serialsText || ""}
                            onChange={(e) => setLines(prev => prev.map(l => l.key === ln.key ? { ...l, serialsText: e.target.value } : l))}
                          />
                        ) : (
                          <div className="text-xs text-muted-foreground">—</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => handleRemoveLine(ln.key)} disabled={lines.length === 1}>Remove</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell colSpan={5} className="text-right">
                      <Button variant="outline" size="sm" onClick={handleAddLine}>Add Line</Button>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button disabled={!canSubmit} onClick={async () => {
                try {
                  setError(null);
                  setBusy(true);
                  const supabase = await createClient();
                  // Validate vendor exists
                  const { data: vendorExists, error: vendorCheckError } = await supabase
                    .from("vendors")
                    .select("vendor_id")
                    .eq("vendor_id", Number(vendorId))
                    .maybeSingle();
                  
                  if (vendorCheckError) {
                    setError("Failed to validate vendor");
                    setBusy(false);
                    toast.error("Failed to validate vendor");
                    return;
                  }
                  
                  if (!vendorExists) {
                    setError("Selected vendor does not exist");
                    setBusy(false);
                    toast.error("Selected vendor does not exist");
                    return;
                  }

                  // Validate project exists if provided
                  if (projectCode) {
                    const { data: projectExists, error: projectCheckError } = await supabase
                      .from("projects")
                      .select("project_code")
                      .eq("project_code", Number(projectCode))
                      .maybeSingle();
                    
                    if (projectCheckError) {
                      setError("Failed to validate project");
                      setBusy(false);
                      toast.error("Failed to validate project");
                      return;
                    }
                    
                    if (!projectExists) {
                      setError("Selected project does not exist");
                      setBusy(false);
                      toast.error("Selected project does not exist");
                      return;
                    }
                  }

                  // Insert header
                  const { data: hdrIns, error: hdrErr } = await supabase
                    .from("receipt_headers")
                    .insert({
                      po_number: poNumber || null,
                      po_type: poType || null,
                      project_code: projectCode ? Number(projectCode) : null,
                      vendor_id: vendorId ? Number(vendorId) : null,
                      igp_number: igpNumber || null,
                      so_number: soNumber || null,
                      notes: notes || null,
                    })
                    .select("receipt_id")
                    .single();
                  
                  if (hdrErr) {
                    if (hdrErr.code === '23503') {
                      setError("Invalid project or vendor ID. Please check your selections.");
                      toast.error("Invalid project or vendor ID");
                    } else {
                      setError(hdrErr.message || "Failed to create receipt header");
                      toast.error(hdrErr.message || "Failed to create receipt header");
                    }
                    setBusy(false);
                    return;
                  }
                  const receiptId = hdrIns?.receipt_id as number;

                  // Prepare lines (filter valid)
                  const validLines = lines
                    .map(l => ({
                      part_number: l.part_number.trim().toUpperCase(),
                      description: l.description.trim(),
                      uom: l.uom.trim(),
                      quantity: Number(l.quantity),
                      item_group_id: l.item_group_id ? Number(l.item_group_id) : null,
                      item_location: l.item_location?.trim() || null,
                      hasSerials: !!l.hasSerials,
                      serials: (l.serialsText || "").split(/\r?\n|,/g).map(s => s.trim()).filter(s => s.length > 0),
                    }))
                    .filter(l => l.part_number && !Number.isNaN(l.quantity) && l.quantity > 0);

                  if (validLines.length === 0) { setBusy(false); toast.message("Receipt created with no lines"); onClose(); onReceiptAdded?.(); return; }

                  // Validate serials counts and duplicates
                  for (const l of validLines) {
                    if (l.hasSerials) {
                      const unique = Array.from(new Set(l.serials));
                      if (unique.length !== l.serials.length) {
                        setError(`Duplicate serials detected for ${l.part_number}`);
                        toast.error(`Duplicate serials for ${l.part_number}`);
                        setBusy(false);
                        return;
                      }
                      if (l.serials.length !== l.quantity) {
                        setError(`Serial count (${l.serials.length}) must equal quantity (${l.quantity}) for ${l.part_number}`);
                        toast.error(`Serials count must equal quantity for ${l.part_number}`);
                        setBusy(false);
                        return;
                      }
                    }
                  }

                  // Upsert/update items quantities BEFORE inserting lines to satisfy FK
                  const itemIdMap: Record<string, number> = {}; // Map part_number to item_id
                  
                  for (const v of validLines) {
                    // Check existing item with matching part_number and project_code
                    const { data: existing, error: exErr } = await supabase
                      .from("items")
                      .select("id, part_number, quantity")
                      .eq("part_number", v.part_number)
                      .eq("project_code", projectCode ? Number(projectCode) : null)
                      .maybeSingle();
                    if (exErr) { setError(exErr.message || "Failed to read items"); setBusy(false); toast.error(exErr.message || "Failed to read items"); return; }
                    
                    if (existing) {
                      const newQty = (existing.quantity ?? 0) + v.quantity;
                      const { error: updErr } = await supabase
                        .from("items")
                        .update({ quantity: newQty })
                        .eq("id", existing.id);
                      if (updErr) { setError(updErr.message || "Failed to update item quantity"); setBusy(false); toast.error(updErr.message || "Failed to update item quantity"); return; }
                      itemIdMap[v.part_number] = existing.id;
                    } else {
                      const { data: newItem, error: insErr } = await supabase
                        .from("items")
                        .insert({
                          part_number: v.part_number,
                          description: v.description || v.part_number,
                          uom: v.uom || "pcs",
                          quantity: v.quantity,
                          item_group_id: v.item_group_id,
                          item_location: v.item_location,
                          project_code: projectCode ? Number(projectCode) : null,
                        })
                        .select("id")
                        .single();
                      if (insErr) { setError(insErr.message || "Failed to create new item"); setBusy(false); toast.error(insErr.message || "Failed to create new item"); return; }
                      itemIdMap[v.part_number] = newItem.id;
                    }
                  }

                  // Insert receipt lines AFTER items exist using item_id
                  const { error: linesErr } = await supabase
                    .from("receipt_lines")
                    .insert(validLines.map(v => ({ receipt_id: receiptId, item_id: itemIdMap[v.part_number], quantity: v.quantity })));
                  if (linesErr) { setError(linesErr.message || "Failed to insert receipt lines"); setBusy(false); toast.error(linesErr.message || "Failed to insert receipt lines"); return; }

                  // Insert item serials for lines that have them using item_id
                  const serialRows = validLines
                    .filter(v => v.hasSerials && v.serials.length > 0)
                    .flatMap(v => v.serials.map(sn => ({
                      item_id: itemIdMap[v.part_number],
                      serial_number: sn,
                      project_code: projectCode ? Number(projectCode) : null,
                      receipt_id: receiptId,
                    })));
                  if (serialRows.length) {
                    // Optional: chunk if too many
                    const BATCH = 500;
                    for (let i = 0; i < serialRows.length; i += BATCH) {
                      const chunk = serialRows.slice(i, i + BATCH);
                      const { error: serErr } = await supabase.from("item_serials").insert(chunk);
                      if (serErr) { setError(serErr.message || "Failed to insert serials"); setBusy(false); toast.error(serErr.message || "Failed to insert serials"); return; }
                    }
                  }

                  toast.success("Receipt created");
                  setBusy(false);
                  onClose();
                  onReceiptAdded?.();
                } catch (e: unknown) {
                  setError(e instanceof Error ? e.message : "Unexpected error");
                  setBusy(false);
                  toast.error(e instanceof Error ? e.message : "Unexpected error");
                }
              }}>Save Receipt</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default AddReceiptModal;


