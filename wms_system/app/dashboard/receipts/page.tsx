import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function ReceiptsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Receipts</h1>
        <p className="text-muted-foreground">
          Record and manage incoming inventory
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Receipt Management</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Receipt management interface will be implemented here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

