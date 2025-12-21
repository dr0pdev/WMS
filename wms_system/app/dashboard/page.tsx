"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, Truck, FileText, FolderKanban, Plus, ArrowRight } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ReceiptViewModal } from "@/components/receipt-view-modal";
import { createClient } from "@/lib/supabase/client";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";

// Code splitting: Lazy load heavy modals
const AddItemModal = dynamic(() => import("@/components/add-item-modal").then(mod => ({ default: mod.AddItemModal })), {
  loading: () => <div>Loading...</div>,
  ssr: false
});

const CHART_COLORS = [
  "#6366F1", "#22C55E", "#F59E0B", "#EF4444", "#06B6D4",
  "#8B5CF6", "#10B981", "#F97316", "#84CC16", "#14B8A6",
];

// Custom tooltip for Pie Chart showing percentage
type PieTooltipProps = {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    payload?: {
      total?: number;
    };
  }>;
};

const PieTooltip = (props: PieTooltipProps) => {
  const { active, payload } = props;
  if (!active || !payload || !payload[0]) return null;
  
  const data = payload[0];
  const total = data.payload?.total || 0;
  const value = data.value ?? 0;
  const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : "0.0";
  
  return (
    <div className="rounded-lg border bg-background p-2 shadow-md">
      <p className="font-medium">{data.name}</p>
      <p className="text-sm text-muted-foreground">
        Value: {value.toLocaleString()} ({percentage}%)
      </p>
    </div>
  );
};

// Custom tooltip for Line Chart
type LineTooltipProps = {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    color?: string;
  }>;
  label?: string;
};

const LineTooltip = (props: LineTooltipProps) => {
  const { active, payload, label } = props;
  if (!active || !payload || !payload.length) return null;
  
  return (
    <div className="rounded-lg border bg-background p-2 shadow-md">
      <p className="font-medium mb-2">{label}</p>
      {payload.map((entry, index) => (
        <p key={index} className="text-sm" style={{ color: entry.color }}>
          {entry.name}: {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
        </p>
      ))}
    </div>
  );
};

export default function DashboardPage() {
  const [showAddItem, setShowAddItem] = useState(false);
  const [loadingCounts, setLoadingCounts] = useState(true);
  const [countsError, setCountsError] = useState<string | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalReceipts, setTotalReceipts] = useState(0);
  const [totalIssues, setTotalIssues] = useState(0);
  const [totalProjects, setTotalProjects] = useState(0);
  const [recentReceipts, setRecentReceipts] = useState<Array<{ receipt_id: number; created_at: string; po_number: string | null; vendor_id: number | null; vendor_name: string | null }>>([]);
  const [recentError, setRecentError] = useState<string | null>(null);
  const [recentIssues, setRecentIssues] = useState<Array<{ issue_id: number; issue_date: string; part_number: string | null; quantity: number | null; project_code: string | null; project_name: string | null }>>([]);
  const [recentIssuesError, setRecentIssuesError] = useState<string | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewId, setViewId] = useState<number | null>(null);
  const [inventorySeries, setInventorySeries] = useState<Array<Record<string, string | number>>>([]);
  const [inventoryStacks, setInventoryStacks] = useState<string[]>([]);
  const [, setTopMovers] = useState<Array<{ part_number: string; movement: number }>>([]);
  const [stockByGroup, setStockByGroup] = useState<Array<{ name: string; value: number; total?: number }>>([]);

  const refreshCounts = useCallback(() => {
    // Reset the groups loaded state to force reload
    setLoadingCounts(true);
    setCountsError(null);
  }, []);

  useEffect(() => {
    let isCancelled = false;
    const loadCounts = async () => {
      setLoadingCounts(true);
      setCountsError(null);
      try {
        const supabase = await createClient();

        const [itemsRes, receiptsRes, issuesRes, projectsRes] = await Promise.all([
          supabase.from("items").select("part_number", { count: "exact", head: true }),
          supabase.from("receipt_headers").select("receipt_id", { count: "exact", head: true }),
          supabase.from("issues_headers").select("issue_id", { count: "exact", head: true }),
          supabase.from("projects").select("project_code", { count: "exact", head: true }).eq("project_status", "ACTIVE"),
        ]);

        if (!isCancelled) {
          if (itemsRes.error || receiptsRes.error || issuesRes.error || projectsRes.error) {
            throw itemsRes.error || receiptsRes.error || issuesRes.error || projectsRes.error;
          }
          setTotalItems(itemsRes.count ?? 0);
          setTotalReceipts(receiptsRes.count ?? 0);
          setTotalIssues(issuesRes.count ?? 0);
          setTotalProjects(projectsRes.count ?? 0);
        }
      } catch (e: unknown) {
        if (!isCancelled) setCountsError(e instanceof Error ? e.message : "Failed to load counts");
      } finally {
        if (!isCancelled) setLoadingCounts(false);
      }
    };
    loadCounts();
    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    let isCancelled = false;
    (async () => {
      try {
        setRecentError(null);
        const supabase = await createClient();
        // Fetch recent headers with vendor_id
        const { data: headers, error: hdrErr } = await supabase
          .from("receipt_headers")
          .select("receipt_id, created_at, po_number, vendor_id")
          .order("created_at", { ascending: false })
          .limit(5);
        if (hdrErr) throw hdrErr;

        const headerRows = (headers as Array<{ receipt_id: number; created_at: string; po_number: string | null; vendor_id: number | null }> | null) ?? [];
        const vendorIds = Array.from(new Set(headerRows.map(r => r.vendor_id).filter((v): v is number => v !== null)));

        let vendorIdToName: Record<string, string> = {};
        if (vendorIds.length) {
          const { data: vendors, error: vErr } = await supabase
            .from("vendors")
            .select("vendor_id, vendor_name")
            .in("vendor_id", vendorIds);
          if (vErr) throw vErr;
          vendorIdToName = Object.fromEntries(
            (vendors as Array<{ vendor_id: number; vendor_name: string }>).map(v => [String(v.vendor_id), v.vendor_name])
          );
        }

        if (!isCancelled) {
          setRecentReceipts(headerRows.map(r => ({
            receipt_id: r.receipt_id,
            created_at: r.created_at,
            po_number: r.po_number ?? null,
            vendor_id: r.vendor_id ?? null,
            vendor_name: r.vendor_id != null ? (vendorIdToName[String(r.vendor_id)] ?? null) : null,
          })));
        }
      } catch (e: unknown) {
        if (!isCancelled) setRecentError(e instanceof Error ? e.message : "Failed to load recent receipts");
      }
    })();
    return () => { isCancelled = true; };
  }, []);

  useEffect(() => {
    let isCancelled = false;
    (async () => {
      try {
        setRecentIssuesError(null);
        const supabase = await createClient();
        const { data, error } = await supabase
          .from("issues_headers")
          .select(`
            issue_id,
            issue_date,
            project_code,
            ogp_number,
            dc_number,
            projects:projects (
              project_name
            )
          `)
          .order("issue_date", { ascending: false })
          .limit(5);
        if (error) throw error;
        if (!isCancelled) {
          const mapped = ((data as unknown) as Array<{ issue_id: number; issue_date: string; project_code: string | null; projects?: { project_name: string } | { project_name: string }[] | null }>) || [];
          setRecentIssues(mapped.map(r => {
            // Handle projects as either single object or array
            const project = Array.isArray(r.projects) ? r.projects[0] : r.projects;
            return {
              issue_id: r.issue_id,
              issue_date: r.issue_date,
              part_number: null, // No single part number for header-level view
              quantity: null, // No single quantity for header-level view
              project_code: r.project_code ?? null,
              project_name: project?.project_name || null,
            };
          }));
        }
      } catch (e: unknown) {
        if (!isCancelled) setRecentIssuesError(e instanceof Error ? e.message : "Failed to load recent issues");
      }
    })();
    return () => { isCancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = await createClient();
        const sinceISO = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { data: groupsData } = await supabase.from("item_groups").select("item_group_id, name");
        const groupIdToName: Record<string, string> = Object.fromEntries((groupsData as Array<{ item_group_id: number; name: string }> || []).map((g) => [String(g.item_group_id), g.name]));
        const { data: itemsData } = await supabase.from("items").select("part_number, item_group_id, quantity, uom");
        const partToGroupName: Record<string, string> = Object.fromEntries((itemsData as Array<{ part_number: string; item_group_id: number; quantity: number; uom?: string }> || []).map((it) => [String(it.part_number), groupIdToName[String(it.item_group_id)] || "Other"]));
        // Create mapping from part_number to UoM for normalization
        const partToUom: Record<string, string> = Object.fromEntries((itemsData as Array<{ part_number: string; uom?: string }> || []).map((it) => [String(it.part_number), (it.uom || "").toLowerCase().trim()]));
        
        // Helper function to normalize quantity based on UoM
        // Only counting units (Nos, pcs, etc.) use actual quantities
        // All other units (length, weight, volume, area, etc.) are normalized to 1
        const normalizeQuantity = (partNumber: string, quantity: number): number => {
          const uom = partToUom[partNumber] || "";
          // List of counting/discrete units that should use actual quantities
          const countingUnits = [
            "nos", "no", "pcs", "pc", "pieces", "piece", 
            "units", "unit", "each", "qty", "quantity",
            "count", "cnt", "pkg", "package", "packages",
            "box", "boxes", "carton", "cartons", "bundle", "bundles"
          ];
          // If UoM is empty or not a counting unit, normalize to 1
          if (!uom || !countingUnits.includes(uom)) {
            return 1; // Treat as 1 quantity for non-counting units
          }
          return quantity; // Use actual quantity for counting units
        };
        const { data: hdrs } = await supabase.from("receipt_headers").select("receipt_id, created_at").gte("created_at", sinceISO);
        const receiptIds = (hdrs as Array<{ receipt_id: number; created_at: string }> || []).map((h) => h.receipt_id);
        let recLines: Array<{ receipt_id: number; item_id: number; quantity: number }> = [];
        let itemIdToPart: Record<number, string> = {};
        if (receiptIds.length) {
          const { data: rl } = await supabase.from("receipt_lines").select("receipt_id, item_id, quantity").in("receipt_id", receiptIds);
          recLines = (rl as Array<{ receipt_id: number; item_id: number; quantity: number }>) || [];
          // Get part numbers for these items (UoM already fetched in initial itemsData)
          const itemIds = Array.from(new Set(recLines.map(l => l.item_id)));
          if (itemIds.length) {
            const { data: itemsData } = await supabase.from("items").select("id, part_number, uom").in("id", itemIds);
            itemIdToPart = Object.fromEntries((itemsData as Array<{ id: number; part_number: string; uom?: string }> || []).map(i => [i.id, i.part_number]));
            // Update partToUom mapping with any items that might not be in the initial fetch
            (itemsData as Array<{ part_number: string; uom?: string }> || []).forEach(it => {
              if (!partToUom[it.part_number]) {
                partToUom[it.part_number] = (it.uom || "").toLowerCase().trim();
              }
            });
          }
        }
        const recIdToDate: Record<string, string> = Object.fromEntries((hdrs as Array<{ receipt_id: number; created_at: string }> || []).map((h) => [String(h.receipt_id), h.created_at]));
        // Get issues data from issues_lines joined with issues_headers
        const { data: issuesData } = await supabase
          .from("issues_lines")
          .select(`
            item_id,
            quantity,
            issues_headers!inner (
              issue_date
            )
          `)
          .gte("issues_headers.issue_date", sinceISO);
        
        // Get part numbers for issue items (UoM already fetched in initial itemsData)
        let issueItemIdToPart: Record<number, string> = {};
        if (issuesData && issuesData.length) {
          const issueItemIds = Array.from(new Set((issuesData as Array<{ item_id: number }>).map(i => i.item_id)));
          if (issueItemIds.length) {
            const { data: itemsData } = await supabase.from("items").select("id, part_number, uom").in("id", issueItemIds);
            issueItemIdToPart = Object.fromEntries((itemsData as Array<{ id: number; part_number: string; uom?: string }> || []).map(i => [i.id, i.part_number]));
            // Update partToUom mapping with any items that might not be in the initial fetch
            (itemsData as Array<{ part_number: string; uom?: string }> || []).forEach(it => {
              if (!partToUom[it.part_number]) {
                partToUom[it.part_number] = (it.uom || "").toLowerCase().trim();
              }
            });
          }
        }
        
        // Flatten the issues data to match the old structure
        const issues = ((issuesData as unknown) as Array<{ item_id: number; quantity: number; issues_headers: { issue_date: string } }> || []).map((issue) => ({
          part_number: issueItemIdToPart[issue.item_id] || "",
          quantity: issue.quantity,
          issue_date: issue.issues_headers.issue_date,
        }));
        const dayKey = (d: string) => new Date(d).toISOString().slice(0, 10);
        const groupsSet = new Set<string>();
        const dayGroupToReceipts: Record<string, number> = {};
        const dayGroupToIssues: Record<string, number> = {};
        for (const r of recLines) {
          const createdAt = recIdToDate[String(r.receipt_id)];
          if (!createdAt) continue;
          const dk = dayKey(createdAt);
          const partNum = itemIdToPart[r.item_id] || "";
          const g = partToGroupName[partNum] || "Other";
          groupsSet.add(g);
          const key = `${dk}::${g}`;
          const normalizedQty = normalizeQuantity(partNum, Number(r.quantity || 0));
          dayGroupToReceipts[key] = (dayGroupToReceipts[key] || 0) + normalizedQty;
        }
        for (const is of (issues || [])) {
          const dk = dayKey(is.issue_date);
          const g = partToGroupName[String(is.part_number)] || "Other";
          groupsSet.add(g);
          const key = `${dk}::${g}`;
          const normalizedQty = normalizeQuantity(String(is.part_number), Number(is.quantity || 0));
          dayGroupToIssues[key] = (dayGroupToIssues[key] || 0) + normalizedQty;
        }
        const stacks = Array.from(groupsSet).sort();
        const days = new Set<string>();
        Object.keys(dayGroupToReceipts).forEach(k => days.add(k.split("::")[0]));
        Object.keys(dayGroupToIssues).forEach(k => days.add(k.split("::")[0]));
        const sortedDays = Array.from(days).sort();
        const series = sortedDays.map((d) => {
          const row: Record<string, string | number> = { day: d };
          stacks.forEach((g) => {
            const r = dayGroupToReceipts[`${d}::${g}`] || 0;
            const i = dayGroupToIssues[`${d}::${g}`] || 0;
            row[g] = r - i;
          });
          return row;
        });
        const moverMap: Record<string, number> = {};
        for (const r of recLines) {
          const partNum = itemIdToPart[r.item_id] || "";
          if (partNum) {
            const normalizedQty = normalizeQuantity(partNum, Number(r.quantity || 0));
            moverMap[partNum] = (moverMap[partNum] || 0) + normalizedQty;
          }
        }
        for (const is of (issues || [])) {
          if (is.part_number) {
            const normalizedQty = normalizeQuantity(String(is.part_number), Number(is.quantity || 0));
            moverMap[is.part_number] = (moverMap[is.part_number] || 0) + normalizedQty;
          }
        }
        const movers = Object.entries(moverMap).map(([part_number, movement]) => ({ part_number, movement })).sort((a, b) => b.movement - a.movement).slice(0, 10);
        const groupQty: Record<string, number> = {};
        // Use the initial itemsData which includes uom
        const allItemsData = itemsData as Array<{ part_number: string; item_group_id: number; quantity: number; uom?: string }> || [];
        for (const it of allItemsData) {
          const g = groupIdToName[String(it.item_group_id)] || "Other";
          const normalizedQty = normalizeQuantity(String(it.part_number), Number(it.quantity || 0));
          groupQty[g] = (groupQty[g] || 0) + normalizedQty;
        }
        const donutEntries = Object.entries(groupQty).map(([name, value]) => ({ name, value }));
        const totalStock = donutEntries.reduce((sum, entry) => sum + entry.value, 0);
        const donut = donutEntries.map(entry => ({ ...entry, total: totalStock })).sort((a, b) => b.value - a.value);
        if (!cancelled) {
          setInventoryStacks(stacks);
          setInventorySeries(series);
          setTopMovers(movers);
          setStockByGroup(donut);
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome to your Warehouse Management System
        </p>
      </div>

      {/* Charts (compact at bottom) */}
      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Inventory Flow (Last 30 days)</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={inventorySeries}>
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip content={<LineTooltip />} />
                {/* Legend intentionally omitted to avoid type mismatch in current setup */}
                {inventoryStacks.map((g, idx) => (
                  <Line key={g} type="monotone" dataKey={g} strokeWidth={2} dot={false} stroke={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Stock by Item Group</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stockByGroup} dataKey="value" nameKey="name" outerRadius={90} innerRadius={50}>
                  {stockByGroup.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<PieTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900 dark:border-purple-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              <CardTitle className="text-sm font-medium text-purple-900 dark:text-purple-100">Total Items</CardTitle>
            </div>
            <Button variant="outline" size="sm" className="h-7 gap-1 border-purple-300 text-purple-700 hover:bg-purple-200 dark:border-purple-700 dark:text-purple-300 dark:hover:bg-purple-800" onClick={() => setShowAddItem(true)}>
              <Plus className="h-3 w-3" />
              <span className="text-xs">Add Item</span>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-900 dark:text-purple-100">{loadingCounts ? "—" : totalItems}</div>
            <p className="text-xs text-purple-700 dark:text-purple-300">
              Items in inventory
            </p>
            {countsError && (
              <p className="text-xs text-red-600">{countsError}</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900 dark:border-purple-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              <CardTitle className="text-sm font-medium text-purple-900 dark:text-purple-100">Receipts</CardTitle>
            </div>
            <Button variant="outline" size="sm" className="h-7 gap-1 border-purple-300 text-purple-700 hover:bg-purple-200 dark:border-purple-700 dark:text-purple-300 dark:hover:bg-purple-800" asChild>
              <Link href="/dashboard/receipts">
                <Plus className="h-3 w-3" />
                <span className="text-xs">New Receipt</span>
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-900 dark:text-purple-100">{loadingCounts ? "—" : totalReceipts}</div>
            <p className="text-xs text-purple-700 dark:text-purple-300">
              Total receipts recorded
            </p>
            {countsError && (
              <p className="text-xs text-red-600">{countsError}</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900 dark:border-purple-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              <CardTitle className="text-sm font-medium text-purple-900 dark:text-purple-100">Issues</CardTitle>
            </div>
            <Button variant="outline" size="sm" className="h-7 gap-1 border-purple-300 text-purple-700 hover:bg-purple-200 dark:border-purple-700 dark:text-purple-300 dark:hover:bg-purple-800" asChild>
              <Link href="/dashboard/issues">
                <Plus className="h-3 w-3" />
                <span className="text-xs">New Issue</span>
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-900 dark:text-purple-100">{loadingCounts ? "—" : totalIssues}</div>
            <p className="text-xs text-purple-700 dark:text-purple-300">
              Items issued to projects
            </p>
            {countsError && (
              <p className="text-xs text-red-600">{countsError}</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900 dark:border-purple-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              <CardTitle className="text-sm font-medium text-purple-900 dark:text-purple-100">Active Projects</CardTitle>
            </div>
            <Button variant="outline" size="sm" className="h-7 gap-1 border-purple-300 text-purple-700 hover:bg-purple-200 dark:border-purple-700 dark:text-purple-300 dark:hover:bg-purple-800" asChild>
              <Link href="/dashboard/projects">
                <span className="text-xs">View All</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-900 dark:text-purple-100">{loadingCounts ? "—" : totalProjects}</div>
            <p className="text-xs text-purple-700 dark:text-purple-300">
              Projects in progress
            </p>
            {countsError && (
              <p className="text-xs text-red-600">{countsError}</p>
            )}
          </CardContent>
        </Card>
      </div>

      

      {/* Recent Activity */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Recent Receipts</CardTitle>
            <Button variant="outline" size="sm" className="h-7 gap-1" asChild>
              <Link href="/dashboard/receipts">
                <span className="text-xs">View All</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentError ? (
              <p className="text-sm text-red-600">{recentError}</p>
            ) : recentReceipts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recent receipts to display</p>
            ) : (
              <div className="space-y-2">
                {recentReceipts.map(r => (
                  <div key={r.receipt_id} className="flex items-center justify-between text-sm cursor-pointer" onClick={() => { setViewId(r.receipt_id); setViewOpen(true); }}>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">#{r.receipt_id}</span>
                      <span className="text-muted-foreground">{r.po_number || "—"}</span>
                    </div>
                    <div className="flex items-center gap-3 text-muted-foreground">
                      <span>{r.vendor_name || "Unknown vendor"}</span>
                      <span>{new Date(r.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Recent Issues</CardTitle>
            <Button variant="outline" size="sm" className="h-7 gap-1" asChild>
              <Link href="/dashboard/issues">
                <span className="text-xs">View All</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentIssuesError ? (
              <p className="text-sm text-red-600">{recentIssuesError}</p>
            ) : recentIssues.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recent issues to display</p>
            ) : (
              <div className="space-y-2">
                {recentIssues.map(is => (
                  <div key={is.issue_id} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">#{is.issue_id}</span>
                      <span className="text-muted-foreground">Project: {is.project_name || is.project_code || "—"}</span>
                    </div>
                    <div className="flex items-center gap-3 text-muted-foreground">
                      <span>{new Date(is.issue_date).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <AddItemModal 
        open={showAddItem} 
        onClose={() => setShowAddItem(false)} 
        onItemAdded={refreshCounts}
      />
      <ReceiptViewModal open={viewOpen} onClose={() => setViewOpen(false)} receiptId={viewId} />
    </div>
  );
}

