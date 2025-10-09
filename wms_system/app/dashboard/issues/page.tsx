import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function IssuesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Issues</h1>
        <p className="text-muted-foreground">
          Track items issued to projects
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Issue Management</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Issue management interface will be implemented here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

