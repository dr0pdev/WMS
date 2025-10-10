"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AddItemModal } from "@/components/add-item-modal";

export default function ItemsPage() {
  const [showAddModal, setShowAddModal] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Items</h1>
          <p className="text-muted-foreground">
            Manage your inventory items and stock levels
          </p>
        </div>
        <Button onClick={() => setShowAddModal(true)}>Add Item</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Item Management</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Item management interface will be implemented here.
          </p>
        </CardContent>
      </Card>

      <AddItemModal open={showAddModal} onClose={() => setShowAddModal(false)} />
    </div>
  );
}

