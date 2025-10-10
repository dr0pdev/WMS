import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, Truck, FileText, FolderKanban, Plus, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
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
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-sm font-medium">Total Items</CardTitle>
            </div>
            <Button variant="outline" size="sm" className="h-7 gap-1" asChild>
              <Link href="/dashboard/items">
                <Plus className="h-3 w-3" />
                <span className="text-xs">Add Item</span>
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">0</div>
            <p className="text-xs text-muted-foreground">
              Items in inventory
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-sm font-medium">Receipts</CardTitle>
            </div>
            <Button variant="outline" size="sm" className="h-7 gap-1" asChild>
              <Link href="/dashboard/receipts">
                <Plus className="h-3 w-3" />
                <span className="text-xs">New Receipt</span>
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">0</div>
            <p className="text-xs text-muted-foreground">
              Total receipts recorded
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-sm font-medium">Issues</CardTitle>
            </div>
            <Button variant="outline" size="sm" className="h-7 gap-1" asChild>
              <Link href="/dashboard/issues">
                <Plus className="h-3 w-3" />
                <span className="text-xs">New Issue</span>
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">0</div>
            <p className="text-xs text-muted-foreground">
              Items issued to projects
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-sm font-medium">Active Projects</CardTitle>
            </div>
            <Button variant="outline" size="sm" className="h-7 gap-1" asChild>
              <Link href="/dashboard/projects">
                <span className="text-xs">View All</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">0</div>
            <p className="text-xs text-muted-foreground">
              Projects in progress
            </p>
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
    </div>
  );
}

