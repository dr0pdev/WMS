import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";

export default async function ProjectsPage() {
  const supabase = await createClient();
  const { data: projects, error } = await supabase
    .from("Projects")
    .select("project_code, project_name, project_status")
    .order("project_name", { ascending: true });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Projects</h1>
        <p className="text-muted-foreground">List of projects</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Projects</CardTitle>
        </CardHeader>
        <CardContent>
          {error ? (
            <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error.message}
            </div>
          ) : (
            <div className="max-w-[50vw]">
              <div className="rounded-md border">
                <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Project Code</TableHead>
                    <TableHead>Project Name</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(projects || []).map((p) => (
                    <TableRow key={p.project_code}>
                      <TableCell className="font-medium">{p.project_code}</TableCell>
                      <TableCell>{p.project_name}</TableCell>
                      <TableCell>
                        <span
                          className={
                            p.project_status === "ACTIVE"
                              ? "inline-flex items-center rounded bg-green-100 px-2 py-1 text-xs font-medium text-green-800"
                              : "inline-flex items-center rounded bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700"
                          }
                        >
                          {p.project_status}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!projects?.length && (
                    <TableRow>
                      <TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">
                        No projects found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

