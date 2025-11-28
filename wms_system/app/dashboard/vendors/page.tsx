"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { VendorsTable } from "@/components/vendors-table";
import { AddVendorModal } from "@/components/add-vendor-modal";
import { createClient } from "@/lib/supabase/client";
import { Plus, Printer } from "lucide-react";
import { printVendorItems } from "@/components/vendor-items-print-modal";

type Vendor = {
  vendor_id: number;
  vendor_name: string;
};

type VendorItem = {
  receipt_line_id: number;
  part_number: string;
  description: string;
  quantity: number;
  igp_number: string | null;
  po_number: string | null;
  receipt_id: number;
};

export default function VendorsPage() {
  const [showAddModal, setShowAddModal] = useState(false);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVendorId, setSelectedVendorId] = useState<string>("");
  const [vendorItems, setVendorItems] = useState<VendorItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [itemsError, setItemsError] = useState<string | null>(null);

  const fetchVendors = async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();
      
      const { data, error } = await supabase
        .from("vendors")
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

  const fetchVendorItems = async (vendorId: string) => {
    if (!vendorId) {
      setVendorItems([]);
      return;
    }

    try {
      setLoadingItems(true);
      setItemsError(null);
      const supabase = await createClient();

      // Fetch receipt headers for this vendor
      const { data: receipts, error: receiptsError } = await supabase
        .from("receipt_headers")
        .select("receipt_id, igp_number, po_number")
        .eq("vendor_id", Number(vendorId))
        .order("created_at", { ascending: false });

      if (receiptsError) throw receiptsError;

      if (!receipts || receipts.length === 0) {
        setVendorItems([]);
        setLoadingItems(false);
        return;
      }

      const receiptIds = receipts.map(r => r.receipt_id);
      const receiptIdToIgp: Record<number, string | null> = Object.fromEntries(
        receipts.map(r => [r.receipt_id, r.igp_number])
      );
      const receiptIdToPo: Record<number, string | null> = Object.fromEntries(
        receipts.map(r => [r.receipt_id, r.po_number])
      );

      // Fetch receipt lines for these receipts
      const { data: receiptLines, error: linesError } = await supabase
        .from("receipt_lines")
        .select("receipt_line_id, receipt_id, item_id, quantity")
        .in("receipt_id", receiptIds)
        .order("receipt_id", { ascending: false });

      if (linesError) throw linesError;

      if (!receiptLines || receiptLines.length === 0) {
        setVendorItems([]);
        setLoadingItems(false);
        return;
      }

      // Get unique item IDs
      const itemIds = Array.from(new Set(receiptLines.map(rl => rl.item_id).filter((id): id is number => id !== null)));
      
      if (itemIds.length === 0) {
        setVendorItems([]);
        setLoadingItems(false);
        return;
      }

      // Fetch item details
      const { data: items, error: itemsError } = await supabase
        .from("items")
        .select("id, part_number, description")
        .in("id", itemIds);

      if (itemsError) throw itemsError;

      const itemIdToData: Record<number, { part_number: string; description: string }> = Object.fromEntries(
        (items || []).map(item => [item.id, { part_number: item.part_number, description: item.description }])
      );

      // Combine data
      const vendorItemsData: VendorItem[] = receiptLines
        .map(rl => {
          const itemData = itemIdToData[rl.item_id];
          if (!itemData) return null;
          return {
            receipt_line_id: rl.receipt_line_id,
            part_number: itemData.part_number,
            description: itemData.description,
            quantity: rl.quantity,
            igp_number: receiptIdToIgp[rl.receipt_id] || null,
            po_number: receiptIdToPo[rl.receipt_id] || null,
            receipt_id: rl.receipt_id,
          };
        })
        .filter((item): item is VendorItem => item !== null);

      setVendorItems(vendorItemsData);
    } catch (err: unknown) {
      setItemsError(err instanceof Error ? err.message : "Failed to load vendor items");
    } finally {
      setLoadingItems(false);
    }
  };

  useEffect(() => {
    fetchVendorItems(selectedVendorId);
  }, [selectedVendorId]);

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
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold">View Items by Vendor</h3>
                    {selectedVendorId && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => printVendorItems(Number(selectedVendorId))}
                        className="flex items-center gap-2"
                      >
                        <Printer className="h-4 w-4" />
                        Print
                      </Button>
                    )}
                  </div>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="vendorSelect">Select Vendor</Label>
                      <select
                        id="vendorSelect"
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={selectedVendorId}
                        onChange={(e) => setSelectedVendorId(e.target.value)}
                      >
                        <option value="">-- Select a vendor --</option>
                        {vendors.map((vendor) => (
                          <option key={vendor.vendor_id} value={String(vendor.vendor_id)}>
                            {vendor.vendor_id} - {vendor.vendor_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedVendorId && (
                      <div className="mt-4">
                        {itemsError ? (
                          <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                            {itemsError}
                          </div>
                        ) : loadingItems ? (
                          <div className="py-8 text-center text-muted-foreground">Loading items...</div>
                        ) : vendorItems.length === 0 ? (
                          <div className="py-8 text-center text-muted-foreground">
                            No items found for this vendor.
                          </div>
                        ) : (
                          <div className="rounded-md border max-h-[600px] overflow-auto">
                            <Table>
                              <TableHeader className="sticky top-0 bg-background z-10">
                                <TableRow>
                                  <TableHead>Part Number</TableHead>
                                  <TableHead>Description</TableHead>
                                  <TableHead className="text-right">Quantity</TableHead>
                                  <TableHead>PO Number</TableHead>
                                  <TableHead>IGP Number</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {vendorItems.map((item) => (
                                  <TableRow key={item.receipt_line_id}>
                                    <TableCell className="font-medium">{item.part_number}</TableCell>
                                    <TableCell>{item.description}</TableCell>
                                    <TableCell className="text-right">{item.quantity}</TableCell>
                                    <TableCell>{item.po_number || "—"}</TableCell>
                                    <TableCell>{item.igp_number || "—"}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </div>
                    )}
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

