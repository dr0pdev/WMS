import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function ItemsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Items</h1>
        <p className="text-muted-foreground">
          Manage your inventory items and stock levels
        </p>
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
    </div>
  );
}

