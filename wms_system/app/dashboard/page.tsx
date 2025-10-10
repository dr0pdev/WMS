"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, Truck, FileText, FolderKanban, Plus, ArrowRight } from "lucide-react";
import Link from "next/link";
import { AddItemModal } from "@/components/add-item-modal";
import { createClient } from "@/lib/supabase/client";

export default function DashboardPage() {
  const [showAddItem, setShowAddItem] = useState(false);
  const [loadingCounts, setLoadingCounts] = useState(true);
  const [countsError, setCountsError] = useState<string | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalReceipts, setTotalReceipts] = useState(0);
  const [totalIssues, setTotalIssues] = useState(0);
  const [totalProjects, setTotalProjects] = useState(0);

  const refreshCounts = () => {
    // Reset the groups loaded state to force reload
    setLoadingCounts(true);
    setCountsError(null);
  };

  useEffect(() => {
    let isCancelled = false;
    const loadCounts = async () => {
      setLoadingCounts(true);
      setCountsError(null);
      try {
        const supabase = await createClient();

        const [itemsRes, receiptsRes, issuesRes, projectsRes] = await Promise.all([
          supabase.from("items").select("part_number", { count: "exact", head: true }),
          supabase.from("Receipts").select("receipt_id", { count: "exact", head: true }),
          supabase.from("Issues").select("issue_id", { count: "exact", head: true }),
          supabase.from("Projects").select("project_code", { count: "exact", head: true }),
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
      } catch (e: any) {
        if (!isCancelled) setCountsError(e?.message ?? "Failed to load counts");
      } finally {
        if (!isCancelled) setLoadingCounts(false);
      }
    };
    loadCounts();
    return () => {
      isCancelled = true;
    };
  }, []);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome to your Warehouse Management System
        </p>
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
            <p className="text-sm text-muted-foreground">
              No recent receipts to display
            </p>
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
            <p className="text-sm text-muted-foreground">
              No recent issues to display
            </p>
          </CardContent>
        </Card>
      </div>
      <AddItemModal 
        open={showAddItem} 
        onClose={() => setShowAddItem(false)} 
        onItemAdded={refreshCounts}
      />
    </div>
  );
}

