"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VendorsTable } from "@/components/vendors-table";
import { AddVendorModal } from "@/components/add-vendor-modal";
import { createClient } from "@/lib/supabase/client";
import { Users, Plus } from "lucide-react";
import { toast } from "sonner";

type Vendor = {
  vendor_id: number;
  vendor_name: string;
};

export default function VendorsPage() {
  const [showAddModal, setShowAddModal] = useState(false);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchVendors = async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();
      
      const { data, error } = await supabase
        .from("Vendors")
        .select("vendor_id, vendor_name")
        .order("vendor_id", { ascending: true });

      if (error) {
        throw error;
      }

      setVendors((data || []) as Vendor[]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load vendors");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVendors();
  }, []);

  const handleVendorAdded = () => {
    fetchVendors();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Vendors</h1>
          <p className="text-muted-foreground">
            Manage your vendor information and relationships
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setShowAddModal(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add Vendor
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Vendor Management</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="view" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="view">View Vendors</TabsTrigger>
              <TabsTrigger value="manage">Manage Vendors</TabsTrigger>
            </TabsList>

            <TabsContent value="view" className="mt-6">
              {error ? (
                <div className="flex items-center justify-center py-8">
                  <p className="text-red-600">{error}</p>
                </div>
              ) : (
                <VendorsTable 
                  data={vendors} 
                  loading={loading} 
                  onVendorUpdated={fetchVendors} 
                />
              )}
            </TabsContent>

            <TabsContent value="manage" className="mt-6">
              <div className="space-y-6">
                <div className="rounded-md border p-4">
                  <h3 className="text-lg font-semibold mb-4">Vendor Statistics</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-blue-50 dark:bg-blue-950">
                      <Users className="h-8 w-8 text-blue-600 dark:text-blue-400" />
                      <div>
                        <p className="text-sm font-medium text-blue-900 dark:text-blue-100">Total Vendors</p>
                        <p className="text-2xl font-bold text-blue-900 dark:text-blue-100">{vendors.length}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-green-50 dark:bg-green-950">
                      <Users className="h-8 w-8 text-green-600 dark:text-green-400" />
                      <div>
                        <p className="text-sm font-medium text-green-900 dark:text-green-100">Active Vendors</p>
                        <p className="text-2xl font-bold text-green-900 dark:text-green-100">{vendors.length}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-purple-50 dark:bg-purple-950">
                      <Users className="h-8 w-8 text-purple-600 dark:text-purple-400" />
                      <div>
                        <p className="text-sm font-medium text-purple-900 dark:text-purple-100">Recent Activity</p>
                        <p className="text-2xl font-bold text-purple-900 dark:text-purple-100">—</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-md border p-4">
                  <h3 className="text-lg font-semibold mb-4">Quick Actions</h3>
                  <div className="flex flex-wrap gap-2">
                    <Button 
                      variant="outline" 
                      onClick={() => setShowAddModal(true)}
                      className="flex items-center gap-2"
                    >
                      <Plus className="h-4 w-4" />
                      Add New Vendor
                    </Button>
                    <Button 
                      variant="outline" 
                      onClick={() => {
                        // Export functionality is handled in the table component
                        toast.info("Use the Export CSV button in the table above");
                      }}
                    >
                      Export Vendors
                    </Button>
                  </div>
                </div>

                <div className="rounded-md border p-4">
                  <h3 className="text-lg font-semibold mb-4">Vendor Information</h3>
                  <div className="text-sm text-muted-foreground space-y-2">
                    <p>• Vendors are identified by unique numeric IDs</p>
                    <p>• Vendor names should be descriptive and consistent</p>
                    <p>• Vendors with existing receipts cannot be deleted</p>
                    <p>• All vendor data is stored securely in the database</p>
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <AddVendorModal 
        open={showAddModal} 
        onClose={() => setShowAddModal(false)} 
        onVendorAdded={handleVendorAdded}
      />
    </div>
  );
}

