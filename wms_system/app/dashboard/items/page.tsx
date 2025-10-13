"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
          <Button onClick={() => {/* TODO: Implement bulk manage */}}>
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
    </div>
  );
}

