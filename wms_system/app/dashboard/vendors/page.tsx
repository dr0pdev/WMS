import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function VendorsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Vendors</h1>
        <p className="text-muted-foreground">
          Manage your vendor information
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Vendor Management</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Vendor management interface will be implemented here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

