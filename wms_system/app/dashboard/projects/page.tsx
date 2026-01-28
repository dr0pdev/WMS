"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/client";
import { ChevronDown, Package, MoreHorizontal, Move, Edit, Receipt, Send, Pencil, BarChart3, Eye } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { MoveItemModal } from "@/components/move-item-modal";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import React from "react";

type ItemGroupItemsModalProps = {
  open: boolean;
  onClose: () => void;
  projectCode: string;
  projectName: string;
  itemGroupName: string;
  itemGroupId: number | null;
};

// Modal to view items in inventory for a specific item group
const ItemGroupItemsModal = ({ open, onClose, projectCode, projectName, itemGroupName, itemGroupId }: ItemGroupItemsModalProps) => {
  const [items, setItems] = useState<Array<{
    part_number: string;
    description: string | null;
    uom: string | null;
    quantity: number | null;
    item_location: string | null;
  }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setItems([]);
      setError(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();
        
        let query = supabase
          .from("items")
          .select("part_number, description, uom, quantity, item_location")
          .eq("project_code", projectCode)
          .gt("quantity", 0);
        
        // Handle null item_group_id (Uncategorized items)
        if (itemGroupId === null) {
          query = query.is("item_group_id", null);
        } else {
          query = query.eq("item_group_id", itemGroupId);
        }
        
        const { data, error: fetchError } = await query.order("part_number", { ascending: true });

        if (fetchError) throw fetchError;
        
        if (!cancelled) {
          setItems((data || []).map((item: { part_number: string; description: string | null; uom: string | null; quantity: number | null; item_location: string | null }) => ({
            part_number: item.part_number,
            description: item.description,
            uom: item.uom,
            quantity: item.quantity,
            item_location: item.item_location,
          })));
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load items");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, projectCode, itemGroupId]);

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Items in Inventory - {itemGroupName}
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            Project: {projectName} ({projectCode})
          </p>
        </DialogHeader>
        
        {error ? (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Loading items...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
            No items found in inventory for this item group.
          </div>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Part Number</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>UOM</TableHead>
                  <TableHead className="text-right">Quantity</TableHead>
                  <TableHead>Location</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.part_number}>
                    <TableCell className="font-medium">{item.part_number}</TableCell>
                    <TableCell>{item.description || "—"}</TableCell>
                    <TableCell>{item.uom || "—"}</TableCell>
                    <TableCell className="text-right font-medium">
                      {item.quantity?.toLocaleString() || 0}
                    </TableCell>
                    <TableCell>{item.item_location || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

// Modal to view all items in inventory for a specific project
type ProjectInventoryItemsModalProps = {
  open: boolean;
  onClose: () => void;
  projectCode: string;
  projectName: string;
};

const ProjectInventoryItemsModal = ({ open, onClose, projectCode, projectName }: ProjectInventoryItemsModalProps) => {
  const [items, setItems] = useState<Array<{
    part_number: string;
    description: string | null;
    uom: string | null;
    quantity: number | null;
    item_location: string | null;
    item_group_name: string | null;
  }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open || !projectCode) {
      setItems([]);
      setError(null);
      setSearch("");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();
        
        const { data, error: fetchError } = await supabase
          .from("items")
          .select(`
            part_number, 
            description, 
            uom, 
            quantity, 
            item_location,
            item_groups:item_groups!item_group_id (
              name
            )
          `)
          .eq("project_code", projectCode)
          .gt("quantity", 0)
          .order("part_number", { ascending: true });

        if (fetchError) throw fetchError;
        
        if (!cancelled) {
          setItems((data || []).map((item: { 
            part_number: string; 
            description: string | null; 
            uom: string | null; 
            quantity: number | null; 
            item_location: string | null;
            item_groups: { name: string } | { name: string }[] | null;
          }) => {
            const itemGroup = Array.isArray(item.item_groups) ? item.item_groups[0] : item.item_groups;
            return {
              part_number: item.part_number,
              description: item.description,
              uom: item.uom,
              quantity: item.quantity,
              item_location: item.item_location,
              item_group_name: itemGroup?.name || null,
            };
          }));
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load items");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, projectCode]);

  const filteredItems = React.useMemo(() => {
    if (!search.trim()) return items;
    const q = search.toLowerCase();
    return items.filter(item => 
      item.part_number.toLowerCase().includes(q) ||
      (item.description || "").toLowerCase().includes(q) ||
      (item.item_group_name || "").toLowerCase().includes(q)
    );
  }, [items, search]);

  const totalQuantity = React.useMemo(() => {
    return filteredItems.reduce((sum, item) => sum + (item.quantity || 0), 0);
  }, [filteredItems]);

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>
            Items in Inventory - {projectName}
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            Project Code: {projectCode} • {items.length} items • Total Qty: {items.reduce((sum, i) => sum + (i.quantity || 0), 0).toLocaleString()}
          </p>
        </DialogHeader>
        
        {/* Search */}
        <div className="flex items-center gap-2 py-2">
          <Input
            placeholder="Search by part number, description, or item group..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1"
          />
          {search && (
            <Button variant="outline" size="sm" onClick={() => setSearch("")}>
              Clear
            </Button>
          )}
        </div>
        
        {error ? (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Loading items...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
            {items.length === 0 
              ? "No items found in inventory for this project."
              : "No items match your search."}
          </div>
        ) : (
          <div className="flex-1 overflow-hidden">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-muted-foreground">
                Showing {filteredItems.length} of {items.length} items • Total: {totalQuantity.toLocaleString()}
              </p>
            </div>
            <div className="rounded-md border overflow-hidden">
              <div className="max-h-[400px] overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-background z-10">
                    <TableRow>
                      <TableHead>Part Number</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Item Group</TableHead>
                      <TableHead>UOM</TableHead>
                      <TableHead className="text-right">Quantity</TableHead>
                      <TableHead>Location</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredItems.map((item) => (
                      <TableRow key={item.part_number}>
                        <TableCell className="font-medium">{item.part_number}</TableCell>
                        <TableCell>{item.description || "—"}</TableCell>
                        <TableCell>
                          {item.item_group_name ? (
                            <span className="inline-flex items-center rounded bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                              {item.item_group_name}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>{item.uom || "—"}</TableCell>
                        <TableCell className="text-right font-medium">
                          {item.quantity?.toLocaleString() || 0}
                        </TableCell>
                        <TableCell>{item.item_location || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

// Memoized chart component for better performance
const ProjectSummaryCharts = React.memo(({ summary, onViewItems }: { summary: ProjectSummary; onViewItems: (itemGroupName: string, itemGroupId: number | null) => void }) => {
  const CHART_COLORS = React.useMemo(() => [
    "#6366F1", "#22C55E", "#F59E0B", "#EF4444", "#06B6D4",
    "#8B5CF6", "#10B981", "#F97316", "#84CC16", "#14B8A6",
  ], []);

  const barChartData = React.useMemo(() => 
    summary.itemGroupStats.map((stat) => ({
      name: stat.item_group_name.length > 15 
        ? stat.item_group_name.substring(0, 15) + "..." 
        : stat.item_group_name,
      fullName: stat.item_group_name,
      "In Inventory": stat.inInventory,
      "Issued": stat.issued,
    })),
    [summary.itemGroupStats]
  );

  const pieChartData = React.useMemo(() => 
    summary.itemGroupStats
      .filter(stat => stat.inInventory > 0 || stat.issued > 0)
      .map((stat) => ({
        name: stat.item_group_name,
        value: stat.inInventory + stat.issued,
      })),
    [summary.itemGroupStats]
  );

  const hasPieData = pieChartData.length > 0;

  const tooltipLabelFormatter = React.useCallback((label: string) => {
    const fullData = summary.itemGroupStats.find(
      s => s.item_group_name.length > 15 
        ? s.item_group_name.substring(0, 15) + "..." === label
        : s.item_group_name === label
    );
    return fullData?.item_group_name || label;
  }, [summary.itemGroupStats]);

  return (
    <div className="space-y-6">
      {/* Charts Row */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Bar Chart */}
        <div className="space-y-2">
          <h4 className="text-sm font-medium">Items by Group (Inventory vs Issued)</h4>
          <div className="rounded-md border p-4 bg-muted/30">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={barChartData}>
                <XAxis
                  dataKey="name"
                  angle={-45}
                  textAnchor="end"
                  height={100}
                  tick={{ fontSize: 11 }}
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip 
                  formatter={(value: number | undefined, name: string | undefined) => [value ?? 0, name ?? '']}
                  labelFormatter={tooltipLabelFormatter}
                />
                <Legend />
                <Bar dataKey="In Inventory" fill="#22C55E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Issued" fill="#EF4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Pie Chart */}
        {hasPieData && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Total Distribution by Group</h4>
            <div className="rounded-md border p-4 bg-muted/30">
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={pieChartData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => 
                      percent && percent > 0.05 ? `${name}: ${(percent * 100).toFixed(0)}%` : ""
                    }
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {pieChartData.map((entry, index) => (
                      <Cell 
                        key={`cell-${index}`} 
                        fill={CHART_COLORS[index % CHART_COLORS.length]} 
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Summary Table */}
      <div className="space-y-2">
        <h4 className="text-sm font-medium">Detailed Breakdown</h4>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item Group</TableHead>
                <TableHead className="text-right">In Inventory</TableHead>
                <TableHead className="text-right">Issued</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="w-[120px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.itemGroupStats.map((stat, idx) => {
                const total = stat.inInventory + stat.issued;
                return (
                  <TableRow key={idx}>
                    <TableCell className="font-medium">{stat.item_group_name}</TableCell>
                    <TableCell className="text-right font-medium text-green-700">
                      {stat.inInventory.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-medium text-red-700">
                      {stat.issued.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {total.toLocaleString()}
                    </TableCell>
                    <TableCell>
                      {stat.inInventory > 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onViewItems(stat.item_group_name, stat.item_group_id)}
                          className="h-8"
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          View Items
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
});

ProjectSummaryCharts.displayName = "ProjectSummaryCharts";

type Project = {
  project_code: string;
  project_name: string;
  project_status: string;
  is_default?: boolean | null;
};

type ProjectItem = {
  part_number: string;
  description: string;
  uom: string;
  quantity: number;
  item_groups: {
    name: string;
  } | null;
};

type ProjectReceipt = {
  receipt_id: number;
  po_number: string | null;
  po_type: string;
  part_number: string;
  vendor_id: number | null;
  quantity: number;
  igp_number: string | null;
  items: {
    description: string;
  } | null;
  vendor_name?: string | null;
};

type ProjectIssue = {
  issue_id: number;
  issue_date: string;
  part_number: string;
  quantity: number;
  ogp_number: string | null;
  dc_number: string | null;
  items: {
    description: string;
  } | null;
};

type ProjectSummary = {
  project_code: string;
  project_name: string;
  itemGroupStats: Array<{
    item_group_name: string;
    item_group_id: number | null;
    inInventory: number;
    issued: number;
  }>;
};

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [projectItems, setProjectItems] = useState<ProjectItem[]>([]);
  const [projectReceipts, setProjectReceipts] = useState<ProjectReceipt[]>([]);
  const [projectIssues, setProjectIssues] = useState<ProjectIssue[]>([]);
  const [, setLoading] = useState(true);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [receiptsLoading, setReceiptsLoading] = useState(false);
  const [issuesLoading, setIssuesLoading] = useState(false);
  const [, setError] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectStatus, setNewProjectStatus] = useState("ACTIVE");
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [selectedItemForMove, setSelectedItemForMove] = useState<ProjectItem | null>(null);
  const [editProjectModalOpen, setEditProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editProjectName, setEditProjectName] = useState("");
  const [editProjectBusy, setEditProjectBusy] = useState(false);
  const [editProjectError, setEditProjectError] = useState<string | null>(null);
  const [selectedProjectSummary, setSelectedProjectSummary] = useState<ProjectSummary | null>(null);
  const [summariesLoading, setSummariesLoading] = useState(false);
  const [summaryCache, setSummaryCache] = useState<Map<string, ProjectSummary>>(new Map());
  const summaryCacheRef = useRef<Map<string, ProjectSummary>>(new Map());
  const [itemGroupItemsModalOpen, setItemGroupItemsModalOpen] = useState(false);
  const [selectedItemGroupName, setSelectedItemGroupName] = useState<string>("");
  const [selectedItemGroupId, setSelectedItemGroupId] = useState<number | null>(null);
  
  // Projects with inventory state
  const [projectsWithInventory, setProjectsWithInventory] = useState<Array<{
    project_code: string;
    project_name: string;
    project_status: string;
    total_quantity: number;
    item_count: number;
  }>>([]);
  const [inventoryProjectsLoading, setInventoryProjectsLoading] = useState(false);
  const [inventoryItemsModalOpen, setInventoryItemsModalOpen] = useState(false);
  const [selectedInventoryProject, setSelectedInventoryProject] = useState<{
    project_code: string;
    project_name: string;
  } | null>(null);
  
  // Keep ref in sync with state
  useEffect(() => {
    summaryCacheRef.current = summaryCache;
  }, [summaryCache]);

  const fetchProjects = async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();
      
      const { data, error } = await supabase
        .from("projects")
        .select("project_code, project_name, project_status, is_default")
        .order("project_name", { ascending: true });

      if (error) {
        throw error;
      }

      setProjects(data || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load projects");
    } finally {
      setLoading(false);
    }
  };

  const fetchProjectItems = async (projectCode: string) => {
    try {
      setItemsLoading(true);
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
        .eq("project_code", projectCode)
        .order("part_number", { ascending: true });

      if (error) {
        throw error;
      }

      setProjectItems((data || []) as unknown as ProjectItem[]);
    } catch (err: unknown) {
      console.error("Error fetching project items:", err);
      setProjectItems([]);
    } finally {
      setItemsLoading(false);
    }
  };

  const fetchProjectReceipts = async (projectCode: string) => {
    try {
      setReceiptsLoading(true);
      const supabase = await createClient();
      
      const { data, error } = await supabase
        .from("receipt_lines")
        .select(`
          receipt_id,
          item_id,
          quantity,
          receipt_headers:receipt_headers!inner (
            po_number,
            po_type,
            project_code,
            vendor_id,
            igp_number,
            vendors:vendors (
              vendor_name
            )
          ),
          items:items!item_id (
            part_number,
            description
          )
        `)
        .eq("receipt_headers.project_code", projectCode)
        .order("receipt_id", { ascending: false });

      if (error) {
        throw error;
      }

      const rows = ((data as unknown) as Array<{
        receipt_id: number;
        item_id: number | null;
        quantity: number | null;
        receipt_headers?: {
          po_number: string | null;
          po_type: string | null;
          vendor_id: number | null;
          igp_number: string | null;
          vendors?: { vendor_name: string };
        };
        items?: { part_number: string; description: string };
      }> | null) ?? [];
      const mapped: ProjectReceipt[] = rows.map((r) => ({
        receipt_id: r.receipt_id,
        po_number: r.receipt_headers?.po_number ?? null,
        po_type: r.receipt_headers?.po_type ?? "",
        part_number: r.items?.part_number ?? "",
        vendor_id: r.receipt_headers?.vendor_id ?? null,
        quantity: r.quantity ?? 0,
        igp_number: r.receipt_headers?.igp_number ?? null,
        items: r.items ? { description: r.items.description } : null,
        vendor_name: r.receipt_headers?.vendors?.vendor_name ?? null,
      }));
      setProjectReceipts(mapped);
    } catch (err: unknown) {
      console.error("Error fetching project receipts:", err);
      setProjectReceipts([]);
    } finally {
      setReceiptsLoading(false);
    }
  };

  const fetchProjectIssues = async (projectCode: string) => {
    try {
      setIssuesLoading(true);
      const supabase = await createClient();
      
      // First get the issue headers for this project
      const { data: headers, error: headersError } = await supabase
        .from("issues_headers")
        .select(`
          issue_id,
          issue_date,
          ogp_number,
          dc_number
        `)
        .eq("project_code", projectCode)
        .order("issue_date", { ascending: false });

      if (headersError) {
        throw headersError;
      }

      if (!headers || headers.length === 0) {
        setProjectIssues([]);
        return;
      }

      // Get the issue lines for these headers
      const issueIds = headers.map(h => h.issue_id);
      const { data: lines, error: linesError } = await supabase
        .from("issues_lines")
        .select(`
          issue_line_id,
          issue_id,
          item_id,
          quantity,
          items!item_id (
            part_number,
            description
          )
        `)
        .in("issue_id", issueIds);

      if (linesError) {
        throw linesError;
      }

      // Combine headers with lines to create the final data structure
      const combinedData = headers.map(header => {
        const headerLines = lines?.filter(line => line.issue_id === header.issue_id) || [];
        return headerLines.map(line => {
          const itemData = line.items as unknown as { part_number: string; description: string } | null;
          return {
            issue_id: header.issue_id,
            issue_date: header.issue_date,
            part_number: itemData?.part_number || "",
            quantity: line.quantity,
            ogp_number: header.ogp_number,
            dc_number: header.dc_number,
            items: itemData 
              ? { description: itemData.description } 
              : null
          };
        });
      }).flat();

      setProjectIssues(combinedData as ProjectIssue[]);
    } catch (err: unknown) {
      console.error("Error fetching project issues:", err);
      setProjectIssues([]);
    } finally {
      setIssuesLoading(false);
    }
  };

  const fetchProjectsWithInventory = useCallback(async () => {
    try {
      setInventoryProjectsLoading(true);
      const supabase = await createClient();
      
      // Get all items with quantity > 0, grouped by project
      const { data: itemsData, error: itemsError } = await supabase
        .from("items")
        .select(`
          project_code,
          quantity,
          projects:projects!project_code (
            project_name,
            project_status
          )
        `)
        .gt("quantity", 0);

      if (itemsError) throw itemsError;

      // Aggregate by project
      const projectMap = new Map<string, {
        project_code: string;
        project_name: string;
        project_status: string;
        total_quantity: number;
        item_count: number;
      }>();

      (itemsData || []).forEach((item: { 
        project_code: number | null; 
        quantity: number | null;
        projects: { project_name: string; project_status: string } | { project_name: string; project_status: string }[] | null;
      }) => {
        if (!item.project_code) return;
        
        const projectCode = String(item.project_code);
        const project = Array.isArray(item.projects) ? item.projects[0] : item.projects;
        const projectName = project?.project_name || projectCode;
        
        // Exclude WH6 project
        if (projectName === "WH6" || projectCode === "WH6") return;
        
        const existing = projectMap.get(projectCode);
        if (existing) {
          existing.total_quantity += item.quantity || 0;
          existing.item_count += 1;
        } else {
          projectMap.set(projectCode, {
            project_code: projectCode,
            project_name: projectName,
            project_status: project?.project_status || "UNKNOWN",
            total_quantity: item.quantity || 0,
            item_count: 1,
          });
        }
      });

      // Convert to array and sort by total quantity descending
      const projectsList = Array.from(projectMap.values())
        .sort((a, b) => b.total_quantity - a.total_quantity);

      setProjectsWithInventory(projectsList);
    } catch (err: unknown) {
      console.error("Error fetching projects with inventory:", err);
      setProjectsWithInventory([]);
    } finally {
      setInventoryProjectsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProjects();
    fetchProjectsWithInventory();
  }, [fetchProjectsWithInventory]);

  const fetchProjectSummary = useCallback(async (projectCode: string) => {
    // Check cache first using ref to avoid dependency issues
    const cached = summaryCacheRef.current.get(projectCode);
    if (cached) {
      setSelectedProjectSummary(cached);
      return;
    }

    try {
      setSummariesLoading(true);
      const supabase = await createClient();

      // Parallel fetch: project name, inventory, and issue headers
      const [projectRes, inventoryRes, headersRes] = await Promise.all([
        supabase
          .from("projects")
          .select("project_code, project_name")
          .eq("project_code", projectCode)
          .single(),
        supabase
          .from("items")
          .select(`
            quantity,
            item_group_id,
            item_groups:item_groups!item_group_id (
              name
            )
          `)
          .eq("project_code", projectCode),
        supabase
          .from("issues_headers")
          .select("issue_id")
          .eq("project_code", projectCode),
      ]);

      if (projectRes.error) throw projectRes.error;
      if (!projectRes.data) {
        setSelectedProjectSummary(null);
        return;
      }

      if (inventoryRes.error) {
        console.error(`Error fetching inventory for project ${projectCode}:`, inventoryRes.error);
        setSelectedProjectSummary(null);
        return;
      }

      if (headersRes.error) {
        console.error(`Error fetching issue headers for project ${projectCode}:`, headersRes.error);
        setSelectedProjectSummary(null);
        return;
      }

      const projectData = projectRes.data;
      const inventoryData = inventoryRes.data;
      const issueHeaders = headersRes.data;
      let issuedData: Array<{ item_group_id: number | null; quantity: number; item_groups?: { name: string } | null }> = [];

      if (issueHeaders && issueHeaders.length > 0) {
        const issueIds = issueHeaders.map(h => h.issue_id);
        const { data: issuesLinesData, error: issuesError } = await supabase
          .from("issues_lines")
          .select(`
            quantity,
            item_id,
            items:items!item_id (
              item_group_id,
              item_groups:item_groups!item_group_id (
                name
              )
            )
          `)
          .in("issue_id", issueIds);

        if (issuesError) {
          console.error(`Error fetching issue lines for project ${projectCode}:`, issuesError);
        } else {
          issuedData = (issuesLinesData || []).map((line: { quantity: number; item_id: number; items: { item_group_id: number | null; item_groups: { name: string }[] | null }[] }) => {
            const item = Array.isArray(line.items) ? line.items[0] : line.items;
            const itemGroup = Array.isArray(item?.item_groups) ? item.item_groups[0] : item?.item_groups;
            return {
              item_group_id: item?.item_group_id || null,
              quantity: line.quantity || 0,
              item_groups: itemGroup || null,
            };
          });
        }
      }

      // Aggregate by item group
      const groupMap = new Map<string, { item_group_id: number | null; inInventory: number; issued: number }>();

      // Process inventory items
      (inventoryData || []).forEach((item: { item_group_id: number | null; quantity: number; item_groups: { name: string } | { name: string }[] | null }) => {
        const itemGroup = Array.isArray(item.item_groups) ? item.item_groups[0] : item.item_groups;
        const groupName = itemGroup?.name || "Uncategorized";
        const existing = groupMap.get(groupName) || { item_group_id: item.item_group_id || null, inInventory: 0, issued: 0 };
        groupMap.set(groupName, {
          item_group_id: existing.item_group_id || item.item_group_id || null,
          inInventory: existing.inInventory + (item.quantity || 0),
          issued: existing.issued,
        });
      });

      // Process issued items
      issuedData.forEach((item) => {
        const itemGroup = Array.isArray(item.item_groups) ? item.item_groups[0] : item.item_groups;
        const groupName = itemGroup?.name || "Uncategorized";
        const existing = groupMap.get(groupName) || { item_group_id: item.item_group_id || null, inInventory: 0, issued: 0 };
        groupMap.set(groupName, {
          item_group_id: existing.item_group_id || item.item_group_id || null,
          inInventory: existing.inInventory,
          issued: existing.issued + (item.quantity || 0),
        });
      });

      const itemGroupStats = Array.from(groupMap.entries()).map(([name, stats]) => ({
        item_group_name: name,
        item_group_id: stats.item_group_id,
        inInventory: stats.inInventory,
        issued: stats.issued,
      }));

      const summary: ProjectSummary = {
        project_code: projectCode,
        project_name: projectData.project_name,
        itemGroupStats,
      };

      // Cache the summary
      setSummaryCache(prev => {
        const newCache = new Map(prev);
        newCache.set(projectCode, summary);
        summaryCacheRef.current = newCache; // Update ref immediately
        return newCache;
      });
      setSelectedProjectSummary(summary);
    } catch (err: unknown) {
      console.error("Error fetching project summary:", err);
      setSelectedProjectSummary(null);
    } finally {
      setSummariesLoading(false);
    }
  }, []); // No dependencies - uses ref for cache access

  useEffect(() => {
    if (!selectedProject) {
      setSelectedProjectSummary(null);
      return;
    }

    // Check cache first
    const cached = summaryCache.get(selectedProject.project_code);
    if (cached) {
      setSelectedProjectSummary(cached);
    } else {
      fetchProjectSummary(selectedProject.project_code);
    }
  }, [selectedProject, summaryCache, fetchProjectSummary]);

  const handleProjectSelect = useCallback((project: Project) => {
    setSelectedProject(project);
    fetchProjectItems(project.project_code);
    fetchProjectReceipts(project.project_code);
    fetchProjectIssues(project.project_code);
    // Summary will be fetched via useEffect if not cached
  }, []);

  const handleMoveItem = useCallback((item: ProjectItem) => {
    setSelectedItemForMove(item);
    setMoveModalOpen(true);
  }, []);

  const handleItemMoved = useCallback(() => {
    // Refresh the project items after an item is moved
    if (selectedProject) {
      fetchProjectItems(selectedProject.project_code);
      // Invalidate cache for this project's summary
      setSummaryCache(prev => {
        const newCache = new Map(prev);
        newCache.delete(selectedProject.project_code);
        return newCache;
      });
      if (selectedProject) {
        fetchProjectSummary(selectedProject.project_code);
      }
    }
  }, [selectedProject, fetchProjectSummary]);

  const handleEditItem = useCallback((item: ProjectItem) => {
    // TODO: Implement edit item functionality
    console.log("Edit item:", item);
    // This will open a modal or form to edit item details
  }, []);

  const handleCreateProject = useCallback(async () => {
    try {
      setCreateError(null);
      if (!newProjectName.trim()) {
        setCreateError("Project name is required");
        return;
      }
      setCreateBusy(true);
      const supabase = await createClient();
      const { error } = await supabase
        .from("projects")
        .insert({
          project_name: newProjectName,
          project_status: newProjectStatus || "ACTIVE",
        });
      if (error) {
        setCreateError(error.message || "Failed to create project");
        toast.error(error.message || "Failed to create project");
        setCreateBusy(false);
        return;
      }
      setNewProjectName("");
      setNewProjectStatus("ACTIVE");
      await fetchProjects();
      setCreateBusy(false);
      toast.success("Project created");
    } catch (e: unknown) {
      setCreateError(e instanceof Error ? e.message : "Unexpected error");
      toast.error(e instanceof Error ? e.message : "Unexpected error");
      setCreateBusy(false);
    }
  }, [newProjectName, newProjectStatus]);

  const handleToggleProjectStatus = useCallback(async (project: Project) => {
    try {
      const nextStatus = project.project_status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      const supabase = await createClient();
      const { error } = await supabase
        .from("projects")
        .update({ project_status: nextStatus })
        .eq("project_code", project.project_code);
      if (error) {
        console.error("Failed to update project status", error);
        toast.error(error.message || "Failed to update project status");
        return;
      }
      await fetchProjects();
      // Update selected project if it is the one toggled
      const updatedProject = { ...project, project_status: nextStatus };
      setSelectedProject((prev) => (prev && prev.project_code === project.project_code ? updatedProject : prev));
      if (selectedProject && selectedProject.project_code === project.project_code) {
        fetchProjectSummary(project.project_code);
      }
      toast.success(`Project set ${nextStatus}`);
    } catch (e) {
      console.error("Unexpected error updating project status", e);
      toast.error("Unexpected error updating project status");
    }
  }, [selectedProject, fetchProjectSummary]);

  const handleToggleDefaultProject = useCallback(async (project: Project) => {
    try {
      const supabase = await createClient();
      const newDefaultValue = !project.is_default;

      // If setting this project as default, first unset all other default projects
      if (newDefaultValue) {
        const { error: unsetError } = await supabase
          .from("projects")
          .update({ is_default: false })
          .neq("project_code", project.project_code);
        
        if (unsetError) {
          console.error("Failed to unset other default projects", unsetError);
          toast.error("Failed to update default project");
          return;
        }
      }

      // Update the selected project's default status
      const { error } = await supabase
        .from("projects")
        .update({ is_default: newDefaultValue })
        .eq("project_code", project.project_code);

      if (error) {
        console.error("Failed to update default project", error);
        toast.error(error.message || "Failed to update default project");
        return;
      }

      await fetchProjects();
      // Update selected project if it is the one toggled
      const updatedProject = { ...project, is_default: newDefaultValue };
      setSelectedProject((prev) => (prev && prev.project_code === project.project_code ? updatedProject : prev));
      toast.success(newDefaultValue ? "Project set as default" : "Project unset as default");
    } catch (e) {
      console.error("Unexpected error updating default project", e);
      toast.error("Unexpected error updating default project");
    }
  }, []);

  const handleOpenEditProject = useCallback((project: Project) => {
    setEditingProject(project);
    setEditProjectName(project.project_name);
    setEditProjectError(null);
    setEditProjectModalOpen(true);
  }, []);

  const handleCloseEditProject = useCallback(() => {
    setEditingProject(null);
    setEditProjectName("");
    setEditProjectError(null);
    setEditProjectModalOpen(false);
  }, []);

  const handleSaveProjectName = useCallback(async () => {
    if (!editingProject) return;

    try {
      setEditProjectError(null);
      
      if (!editProjectName.trim()) {
        setEditProjectError("Project name is required");
        return;
      }

      setEditProjectBusy(true);
      const supabase = await createClient();
      
      const { error } = await supabase
        .from("projects")
        .update({ project_name: editProjectName.trim() })
        .eq("project_code", editingProject.project_code);

      if (error) {
        setEditProjectError(error.message || "Failed to update project name");
        toast.error(error.message || "Failed to update project name");
        setEditProjectBusy(false);
        return;
      }

      await fetchProjects();
      // Update selected project if it is the one being edited
      const updatedProject = { ...editingProject, project_name: editProjectName.trim() };
      setSelectedProject((prev) => 
        prev && prev.project_code === editingProject.project_code 
          ? updatedProject 
          : prev
      );
      if (selectedProject && selectedProject.project_code === editingProject.project_code) {
        // Invalidate cache and refetch
        setSummaryCache(prev => {
          const newCache = new Map(prev);
          newCache.delete(editingProject.project_code);
          return newCache;
        });
        fetchProjectSummary(editingProject.project_code);
      }
      toast.success("Project name updated successfully");
      handleCloseEditProject();
    } catch (e: unknown) {
      setEditProjectError(e instanceof Error ? e.message : "Unexpected error");
      toast.error(e instanceof Error ? e.message : "Unexpected error");
    } finally {
      setEditProjectBusy(false);
    }
  }, [editingProject, editProjectName, selectedProject, fetchProjectSummary, handleCloseEditProject]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Projects</h1>
        <p className="text-muted-foreground">Manage projects and view project details</p>
      </div>

      {/* Project Selector - Moved to Top */}
      <Card>
        <CardHeader>
          <CardTitle>Select Project</CardTitle>
        </CardHeader>
        <CardContent>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="w-full justify-between">
                {selectedProject ? (
                  <span className="flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    {selectedProject.project_name} ({selectedProject.project_code})
                  </span>
                ) : (
                  "Choose a project to view details..."
                )}
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-96">
              {projects.map((project) => (
                <DropdownMenuItem
                  key={project.project_code}
                  onClick={() => handleProjectSelect(project)}
                  className="cursor-pointer"
                >
                  <div className="flex flex-col">
                    <span className="font-medium">{project.project_name}</span>
                    <span className="text-sm text-muted-foreground">
                      {project.project_code} • {project.project_status}
                    </span>
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </CardContent>
      </Card>

      {/* Project Management Tabs (global) */}
      <Card>
        <CardHeader>
          <CardTitle>Project Management</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="view" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="view">View Projects</TabsTrigger>
              <TabsTrigger value="inventory">Projects with Inventory</TabsTrigger>
              <TabsTrigger value="manage">Manage Projects</TabsTrigger>
            </TabsList>

            <TabsContent value="view" className="mt-6 space-y-6">
              {/* Project Summary - Shown when project is selected */}
              {selectedProject && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-5 w-5" />
                      <CardTitle>Project Summary: {selectedProject.project_name}</CardTitle>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      Overview of items by group for project {selectedProject.project_code}
                    </p>
                  </CardHeader>
                  <CardContent>
                    {summariesLoading ? (
                      <div className="flex items-center justify-center py-12">
                        <div className="text-sm text-muted-foreground">Loading project summary...</div>
                      </div>
                    ) : selectedProjectSummary ? (
                      selectedProjectSummary.itemGroupStats.length === 0 ? (
                        <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
                          No items found for this project.
                        </div>
                      ) : (
                        <ProjectSummaryCharts 
                          summary={selectedProjectSummary} 
                          onViewItems={(itemGroupName, itemGroupId) => {
                            setSelectedItemGroupName(itemGroupName);
                            setSelectedItemGroupId(itemGroupId);
                            setItemGroupItemsModalOpen(true);
                          }}
                        />
                      )
                    ) : (
                      <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
                        Unable to load project summary.
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Projects List */}
              <div>
                <h3 className="text-lg font-semibold mb-4">All Projects</h3>
                <div className="rounded-md border overflow-hidden">
                  <div className="max-h-[600px] overflow-y-auto">
                    <Table>
                      <TableHeader className="sticky top-0 bg-background z-10">
                        <TableRow>
                          <TableHead>Project Code</TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Default</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projects.map((p) => (
                          <TableRow 
                            key={p.project_code}
                            className="cursor-pointer hover:bg-muted/50"
                            onClick={() => handleProjectSelect(p)}
                          >
                            <TableCell className="font-medium">{p.project_code}</TableCell>
                            <TableCell>{p.project_name}</TableCell>
                            <TableCell>
                              <span className={"inline-flex items-center rounded px-2 py-1 text-xs font-medium " + (p.project_status === "ACTIVE" ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-800")}>
                                {p.project_status}
                              </span>
                            </TableCell>
                            <TableCell>
                              {p.is_default ? (
                                <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800">
                                  Default
                                </span>
                              ) : (
                                <span className="text-sm text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                        {!projects.length && (
                          <TableRow>
                            <TableCell colSpan={4} className="h-24 text-center text-sm text-muted-foreground">
                              No projects found.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="inventory" className="mt-6 space-y-6">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold">Projects with Items in Inventory</h3>
                    <p className="text-sm text-muted-foreground">
                      Projects that still have items in stock (excluding WH6)
                    </p>
                  </div>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => fetchProjectsWithInventory()}
                    disabled={inventoryProjectsLoading}
                  >
                    {inventoryProjectsLoading ? "Refreshing..." : "Refresh"}
                  </Button>
                </div>

                {inventoryProjectsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-sm text-muted-foreground">Loading projects with inventory...</div>
                  </div>
                ) : projectsWithInventory.length === 0 ? (
                  <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
                    No projects with items in inventory found (excluding WH6).
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm text-muted-foreground">
                        Found {projectsWithInventory.length} projects with items in inventory
                      </p>
                    </div>
                    <div className="rounded-md border overflow-hidden">
                      <div className="max-h-[600px] overflow-y-auto">
                        <Table>
                          <TableHeader className="sticky top-0 bg-background z-10">
                            <TableRow>
                              <TableHead>Project Code</TableHead>
                              <TableHead>Project Name</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead className="text-right">Items Count</TableHead>
                              <TableHead className="text-right">Total Quantity</TableHead>
                              <TableHead className="w-[120px]">Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {projectsWithInventory.map((p) => (
                              <TableRow key={p.project_code}>
                                <TableCell className="font-medium">{p.project_code}</TableCell>
                                <TableCell>{p.project_name}</TableCell>
                                <TableCell>
                                  <span className={"inline-flex items-center rounded px-2 py-1 text-xs font-medium " + 
                                    (p.project_status === "ACTIVE" ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-800")}>
                                    {p.project_status}
                                  </span>
                                </TableCell>
                                <TableCell className="text-right font-medium">{p.item_count.toLocaleString()}</TableCell>
                                <TableCell className="text-right font-medium text-green-700">
                                  {p.total_quantity.toLocaleString()}
                                </TableCell>
                                <TableCell>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedInventoryProject({
                                        project_code: p.project_code,
                                        project_name: p.project_name,
                                      });
                                      setInventoryItemsModalOpen(true);
                                    }}
                                    className="h-8"
                                  >
                                    <Eye className="h-3.5 w-3.5 mr-1" />
                                    View Items
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </TabsContent>

            <TabsContent value="manage" className="mt-6 space-y-6">
              {/* Project Summary Section - Only shown when project is selected */}
              {selectedProject && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-5 w-5" />
                      <CardTitle>Project Summary: {selectedProject.project_name}</CardTitle>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      Overview of items by group for project {selectedProject.project_code}
                    </p>
                  </CardHeader>
                  <CardContent>
                    {summariesLoading ? (
                      <div className="flex items-center justify-center py-12">
                        <div className="text-sm text-muted-foreground">Loading project summary...</div>
                      </div>
                    ) : selectedProjectSummary ? (
                      selectedProjectSummary.itemGroupStats.length === 0 ? (
                        <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
                          No items found for this project.
                        </div>
                      ) : (
                        <ProjectSummaryCharts 
                          summary={selectedProjectSummary} 
                          onViewItems={(itemGroupName, itemGroupId) => {
                            setSelectedItemGroupName(itemGroupName);
                            setSelectedItemGroupId(itemGroupId);
                            setItemGroupItemsModalOpen(true);
                          }}
                        />
                      )
                    ) : (
                      <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
                        Unable to load project summary.
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Project Management Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Project Management</h3>
                </div>

                <div className="rounded-md border p-4 space-y-3">
                <div className="text-sm font-medium">Create New Project</div>
                {createError && (
                  <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{createError}</div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Input
                    placeholder="Project Name"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                  />
                  <select
                    className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={newProjectStatus}
                    onChange={(e) => setNewProjectStatus(e.target.value)}
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                  <Button onClick={handleCreateProject} disabled={createBusy}>
                    {createBusy ? "Creating..." : "Create Project"}
                  </Button>
                </div>
              </div>

              <div className="rounded-md border overflow-hidden">
                <div className="max-h-[600px] overflow-y-auto">
                  <Table>
                    <TableHeader className="sticky top-0 bg-background z-10">
                      <TableRow>
                        <TableHead>Project Code</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Default</TableHead>
                        <TableHead className="w-[240px]">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {projects.map((p) => (
                        <TableRow key={p.project_code}>
                          <TableCell className="font-medium">{p.project_code}</TableCell>
                          <TableCell>{p.project_name}</TableCell>
                          <TableCell>
                            <span className={"inline-flex items-center rounded px-2 py-1 text-xs font-medium " + (p.project_status === "ACTIVE" ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-800")}>
                              {p.project_status}
                            </span>
                          </TableCell>
                          <TableCell>
                            {p.is_default ? (
                              <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800">
                                Default
                              </span>
                            ) : (
                              <span className="text-sm text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEditProject(p)}
                                title="Edit project name"
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit Name
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleToggleProjectStatus(p)}
                              >
                                {p.project_status === "ACTIVE" ? "Set INACTIVE" : "Set ACTIVE"}
                              </Button>
                              <Button
                                variant={p.is_default ? "default" : "outline"}
                                size="sm"
                                onClick={() => handleToggleDefaultProject(p)}
                              >
                                {p.is_default ? "Unset Default" : "Set Default"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {!projects.length && (
                        <TableRow>
                          <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                            No projects found.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>


      {/* Project Data Tabs */}
      {selectedProject && (
        <Card>
          <CardHeader>
            <CardTitle>
              Project Data for {selectedProject.project_name}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                ({selectedProject.project_code})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="items" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="items" className="flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  Items ({projectItems.length})
                </TabsTrigger>
                <TabsTrigger value="receipts" className="flex items-center gap-2">
                  <Receipt className="h-4 w-4" />
                  Receipts ({projectReceipts.length})
                </TabsTrigger>
                <TabsTrigger value="issues" className="flex items-center gap-2">
                  <Send className="h-4 w-4" />
                  Issues ({projectIssues.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="items" className="mt-6">
                {itemsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-sm text-muted-foreground">Loading items...</div>
                  </div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Part Number</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>UOM</TableHead>
                          <TableHead>Quantity</TableHead>
                          <TableHead>Item Group</TableHead>
                          <TableHead className="w-[50px]">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projectItems.map((item) => (
                          <TableRow key={item.part_number}>
                            <TableCell className="font-medium">{item.part_number}</TableCell>
                            <TableCell>{item.description}</TableCell>
                            <TableCell>{item.uom}</TableCell>
                            <TableCell>{item.quantity}</TableCell>
                            <TableCell>
                              <span className="inline-flex items-center rounded bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                                {item.item_groups?.name || "N/A"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" className="h-8 w-8 p-0">
                                    <span className="sr-only">Open menu</span>
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onClick={() => handleMoveItem(item)}
                                    className="cursor-pointer"
                                  >
                                    <Move className="mr-2 h-4 w-4" />
                                    Move to another project
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => handleEditItem(item)}
                                    className="cursor-pointer"
                                  >
                                    <Edit className="mr-2 h-4 w-4" />
                                    Edit item details
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                        {!projectItems.length && !itemsLoading && (
                          <TableRow>
                            <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                              No items found for this project.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="receipts" className="mt-6">
                {receiptsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-sm text-muted-foreground">Loading receipts...</div>
                  </div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Receipt ID</TableHead>
                          <TableHead>PO Number</TableHead>
                          <TableHead>PO Type</TableHead>
                          <TableHead>Part Number</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>Vendor</TableHead>
                          <TableHead>Quantity</TableHead>
                          <TableHead>IGP Number</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projectReceipts.map((receipt) => (
                          <TableRow key={receipt.receipt_id}>
                            <TableCell className="font-medium">{receipt.receipt_id}</TableCell>
                            <TableCell>{receipt.po_number}</TableCell>
                            <TableCell>
                              <span className="inline-flex items-center rounded bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                                {receipt.po_type}
                              </span>
                            </TableCell>
                            <TableCell className="font-medium">{receipt.part_number}</TableCell>
                            <TableCell>{receipt.items?.description || "N/A"}</TableCell>
                            <TableCell>{receipt.vendor_name || "N/A"}</TableCell>
                            <TableCell>{receipt.quantity}</TableCell>
                            <TableCell>{receipt.igp_number || "N/A"}</TableCell>
                          </TableRow>
                        ))}
                        {!projectReceipts.length && !receiptsLoading && (
                          <TableRow>
                            <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                              No receipts found for this project.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="issues" className="mt-6">
                {issuesLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-sm text-muted-foreground">Loading issues...</div>
                  </div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Issue ID</TableHead>
                          <TableHead>Issue Date</TableHead>
                          <TableHead>Part Number</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>Quantity</TableHead>
                          <TableHead>OGP Number</TableHead>
                          <TableHead>DC Number</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projectIssues.map((issue) => (
                          <TableRow key={issue.issue_id}>
                            <TableCell className="font-medium">{issue.issue_id}</TableCell>
                            <TableCell>{new Date(issue.issue_date).toLocaleDateString()}</TableCell>
                            <TableCell className="font-medium">{issue.part_number}</TableCell>
                            <TableCell>{issue.items?.description || "N/A"}</TableCell>
                            <TableCell>{issue.quantity}</TableCell>
                            <TableCell>{issue.ogp_number || "N/A"}</TableCell>
                            <TableCell>{issue.dc_number || "N/A"}</TableCell>
                          </TableRow>
                        ))}
                        {!projectIssues.length && !issuesLoading && (
                          <TableRow>
                            <TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">
                              No issues found for this project.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>

            </Tabs>
          </CardContent>
        </Card>
      )}

      {/* Move Item Modal */}
      <MoveItemModal
        open={moveModalOpen}
        onClose={() => {
          setMoveModalOpen(false);
          setSelectedItemForMove(null);
        }}
        item={selectedItemForMove}
        currentProjectCode={selectedProject?.project_code || ""}
        onItemMoved={handleItemMoved}
      />

      {/* Edit Project Name Modal */}
      <Dialog open={editProjectModalOpen} onOpenChange={(open) => {
        if (!open) {
          handleCloseEditProject();
        } else {
          setEditProjectModalOpen(true);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Project Name</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {editProjectError && (
              <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">
                {editProjectError}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="edit-project-code">Project Code</Label>
              <Input
                id="edit-project-code"
                value={editingProject?.project_code || ""}
                disabled
                className="bg-muted"
              />
              <p className="text-xs text-muted-foreground">Project code cannot be changed</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-project-name">Project Name</Label>
              <Input
                id="edit-project-name"
                value={editProjectName}
                onChange={(e) => setEditProjectName(e.target.value)}
                placeholder="Enter project name"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !editProjectBusy) {
                    handleSaveProjectName();
                  }
                }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={handleCloseEditProject}
                disabled={editProjectBusy}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveProjectName}
                disabled={editProjectBusy || !editProjectName.trim()}
              >
                {editProjectBusy ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ItemGroupItemsModal
        open={itemGroupItemsModalOpen}
        onClose={() => {
          setItemGroupItemsModalOpen(false);
          setSelectedItemGroupName("");
          setSelectedItemGroupId(null);
        }}
        projectCode={selectedProject?.project_code || ""}
        projectName={selectedProject?.project_name || ""}
        itemGroupName={selectedItemGroupName}
        itemGroupId={selectedItemGroupId}
      />

      {/* Project Inventory Items Modal */}
      <ProjectInventoryItemsModal
        open={inventoryItemsModalOpen}
        onClose={() => {
          setInventoryItemsModalOpen(false);
          setSelectedInventoryProject(null);
        }}
        projectCode={selectedInventoryProject?.project_code || ""}
        projectName={selectedInventoryProject?.project_name || ""}
      />

    </div>
  );
}

