"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/client";
import { ChevronDown, Package, MoreHorizontal, Move, Edit, Receipt, Send, Pencil } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { MoveItemModal } from "@/components/move-item-modal";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

type Project = {
  project_code: string;
  project_name: string;
  project_status: string;
  is_default?: boolean | null;
};

type ProjectItem = {
  part_number: string;
  description: string;
  uom: string;
  quantity: number;
  item_groups: {
    name: string;
  } | null;
};

type ProjectReceipt = {
  receipt_id: number;
  po_number: string | null;
  po_type: string;
  part_number: string;
  vendor_id: number | null;
  quantity: number;
  igp_number: string | null;
  items: {
    description: string;
  } | null;
  vendor_name?: string | null;
};

type ProjectIssue = {
  issue_id: number;
  issue_date: string;
  part_number: string;
  quantity: number;
  ogp_number: string | null;
  dc_number: string | null;
  items: {
    description: string;
  } | null;
};

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [projectItems, setProjectItems] = useState<ProjectItem[]>([]);
  const [projectReceipts, setProjectReceipts] = useState<ProjectReceipt[]>([]);
  const [projectIssues, setProjectIssues] = useState<ProjectIssue[]>([]);
  const [, setLoading] = useState(true);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [receiptsLoading, setReceiptsLoading] = useState(false);
  const [issuesLoading, setIssuesLoading] = useState(false);
  const [, setError] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectStatus, setNewProjectStatus] = useState("ACTIVE");
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [selectedItemForMove, setSelectedItemForMove] = useState<ProjectItem | null>(null);
  const [editProjectModalOpen, setEditProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editProjectName, setEditProjectName] = useState("");
  const [editProjectBusy, setEditProjectBusy] = useState(false);
  const [editProjectError, setEditProjectError] = useState<string | null>(null);

  const fetchProjects = async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();
      
      const { data, error } = await supabase
        .from("projects")
        .select("project_code, project_name, project_status, is_default")
        .order("project_name", { ascending: true });

      if (error) {
        throw error;
      }

      setProjects(data || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load projects");
    } finally {
      setLoading(false);
    }
  };

  const fetchProjectItems = async (projectCode: string) => {
    try {
      setItemsLoading(true);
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
        .eq("project_code", projectCode)
        .order("part_number", { ascending: true });

      if (error) {
        throw error;
      }

      setProjectItems((data || []) as unknown as ProjectItem[]);
    } catch (err: unknown) {
      console.error("Error fetching project items:", err);
      setProjectItems([]);
    } finally {
      setItemsLoading(false);
    }
  };

  const fetchProjectReceipts = async (projectCode: string) => {
    try {
      setReceiptsLoading(true);
      const supabase = await createClient();
      
      const { data, error } = await supabase
        .from("receipt_lines")
        .select(`
          receipt_id,
          item_id,
          quantity,
          receipt_headers:receipt_headers!inner (
            po_number,
            po_type,
            project_code,
            vendor_id,
            igp_number,
            vendors:vendors (
              vendor_name
            )
          ),
          items:items!item_id (
            part_number,
            description
          )
        `)
        .eq("receipt_headers.project_code", projectCode)
        .order("receipt_id", { ascending: false });

      if (error) {
        throw error;
      }

      const rows = ((data as unknown) as Array<{
        receipt_id: number;
        item_id: number | null;
        quantity: number | null;
        receipt_headers?: {
          po_number: string | null;
          po_type: string | null;
          vendor_id: number | null;
          igp_number: string | null;
          vendors?: { vendor_name: string };
        };
        items?: { part_number: string; description: string };
      }> | null) ?? [];
      const mapped: ProjectReceipt[] = rows.map((r) => ({
        receipt_id: r.receipt_id,
        po_number: r.receipt_headers?.po_number ?? null,
        po_type: r.receipt_headers?.po_type ?? "",
        part_number: r.items?.part_number ?? "",
        vendor_id: r.receipt_headers?.vendor_id ?? null,
        quantity: r.quantity ?? 0,
        igp_number: r.receipt_headers?.igp_number ?? null,
        items: r.items ? { description: r.items.description } : null,
        vendor_name: r.receipt_headers?.vendors?.vendor_name ?? null,
      }));
      setProjectReceipts(mapped);
    } catch (err: unknown) {
      console.error("Error fetching project receipts:", err);
      setProjectReceipts([]);
    } finally {
      setReceiptsLoading(false);
    }
  };

  const fetchProjectIssues = async (projectCode: string) => {
    try {
      setIssuesLoading(true);
      const supabase = await createClient();
      
      // First get the issue headers for this project
      const { data: headers, error: headersError } = await supabase
        .from("issues_headers")
        .select(`
          issue_id,
          issue_date,
          ogp_number,
          dc_number
        `)
        .eq("project_code", projectCode)
        .order("issue_date", { ascending: false });

      if (headersError) {
        throw headersError;
      }

      if (!headers || headers.length === 0) {
        setProjectIssues([]);
        return;
      }

      // Get the issue lines for these headers
      const issueIds = headers.map(h => h.issue_id);
      const { data: lines, error: linesError } = await supabase
        .from("issues_lines")
        .select(`
          issue_line_id,
          issue_id,
          item_id,
          quantity,
          items!item_id (
            part_number,
            description
          )
        `)
        .in("issue_id", issueIds);

      if (linesError) {
        throw linesError;
      }

      // Combine headers with lines to create the final data structure
      const combinedData = headers.map(header => {
        const headerLines = lines?.filter(line => line.issue_id === header.issue_id) || [];
        return headerLines.map(line => {
          const itemData = line.items as unknown as { part_number: string; description: string } | null;
          return {
            issue_id: header.issue_id,
            issue_date: header.issue_date,
            part_number: itemData?.part_number || "",
            quantity: line.quantity,
            ogp_number: header.ogp_number,
            dc_number: header.dc_number,
            items: itemData 
              ? { description: itemData.description } 
              : null
          };
        });
      }).flat();

      setProjectIssues(combinedData as ProjectIssue[]);
    } catch (err: unknown) {
      console.error("Error fetching project issues:", err);
      setProjectIssues([]);
    } finally {
      setIssuesLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const handleProjectSelect = (project: Project) => {
    setSelectedProject(project);
    fetchProjectItems(project.project_code);
    fetchProjectReceipts(project.project_code);
    fetchProjectIssues(project.project_code);
  };

  const handleMoveItem = (item: ProjectItem) => {
    setSelectedItemForMove(item);
    setMoveModalOpen(true);
  };

  const handleItemMoved = () => {
    // Refresh the project items after an item is moved
    if (selectedProject) {
      fetchProjectItems(selectedProject.project_code);
    }
  };

  const handleEditItem = (item: ProjectItem) => {
    // TODO: Implement edit item functionality
    console.log("Edit item:", item);
    // This will open a modal or form to edit item details
  };

  const handleCreateProject = async () => {
    try {
      setCreateError(null);
      if (!newProjectName.trim()) {
        setCreateError("Project name is required");
        return;
      }
      setCreateBusy(true);
      const supabase = await createClient();
      const { error } = await supabase
        .from("projects")
        .insert({
          project_name: newProjectName,
          project_status: newProjectStatus || "ACTIVE",
        });
      if (error) {
        setCreateError(error.message || "Failed to create project");
        toast.error(error.message || "Failed to create project");
        setCreateBusy(false);
        return;
      }
      setNewProjectName("");
      setNewProjectStatus("ACTIVE");
      await fetchProjects();
      setCreateBusy(false);
      toast.success("Project created");
    } catch (e: unknown) {
      setCreateError(e instanceof Error ? e.message : "Unexpected error");
      toast.error(e instanceof Error ? e.message : "Unexpected error");
      setCreateBusy(false);
    }
  };

  const handleToggleProjectStatus = async (project: Project) => {
    try {
      const nextStatus = project.project_status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      const supabase = await createClient();
      const { error } = await supabase
        .from("projects")
        .update({ project_status: nextStatus })
        .eq("project_code", project.project_code);
      if (error) {
        console.error("Failed to update project status", error);
        toast.error(error.message || "Failed to update project status");
        return;
      }
      await fetchProjects();
      // Update selected project if it is the one toggled
      setSelectedProject((prev) => (prev && prev.project_code === project.project_code ? { ...prev, project_status: nextStatus } : prev));
      toast.success(`Project set ${nextStatus}`);
    } catch (e) {
      console.error("Unexpected error updating project status", e);
      toast.error("Unexpected error updating project status");
    }
  };

  const handleToggleDefaultProject = async (project: Project) => {
    try {
      const supabase = await createClient();
      const newDefaultValue = !project.is_default;

      // If setting this project as default, first unset all other default projects
      if (newDefaultValue) {
        const { error: unsetError } = await supabase
          .from("projects")
          .update({ is_default: false })
          .neq("project_code", project.project_code);
        
        if (unsetError) {
          console.error("Failed to unset other default projects", unsetError);
          toast.error("Failed to update default project");
          return;
        }
      }

      // Update the selected project's default status
      const { error } = await supabase
        .from("projects")
        .update({ is_default: newDefaultValue })
        .eq("project_code", project.project_code);

      if (error) {
        console.error("Failed to update default project", error);
        toast.error(error.message || "Failed to update default project");
        return;
      }

      await fetchProjects();
      // Update selected project if it is the one toggled
      setSelectedProject((prev) => (prev && prev.project_code === project.project_code ? { ...prev, is_default: newDefaultValue } : prev));
      toast.success(newDefaultValue ? "Project set as default" : "Project unset as default");
    } catch (e) {
      console.error("Unexpected error updating default project", e);
      toast.error("Unexpected error updating default project");
    }
  };

  const handleOpenEditProject = (project: Project) => {
    setEditingProject(project);
    setEditProjectName(project.project_name);
    setEditProjectError(null);
    setEditProjectModalOpen(true);
  };

  const handleCloseEditProject = () => {
    setEditingProject(null);
    setEditProjectName("");
    setEditProjectError(null);
    setEditProjectModalOpen(false);
  };

  const handleSaveProjectName = async () => {
    if (!editingProject) return;

    try {
      setEditProjectError(null);
      
      if (!editProjectName.trim()) {
        setEditProjectError("Project name is required");
        return;
      }

      setEditProjectBusy(true);
      const supabase = await createClient();
      
      const { error } = await supabase
        .from("projects")
        .update({ project_name: editProjectName.trim() })
        .eq("project_code", editingProject.project_code);

      if (error) {
        setEditProjectError(error.message || "Failed to update project name");
        toast.error(error.message || "Failed to update project name");
        setEditProjectBusy(false);
        return;
      }

      await fetchProjects();
      // Update selected project if it is the one being edited
      setSelectedProject((prev) => 
        prev && prev.project_code === editingProject.project_code 
          ? { ...prev, project_name: editProjectName.trim() } 
          : prev
      );
      
      toast.success("Project name updated successfully");
      handleCloseEditProject();
    } catch (e: unknown) {
      setEditProjectError(e instanceof Error ? e.message : "Unexpected error");
      toast.error(e instanceof Error ? e.message : "Unexpected error");
    } finally {
      setEditProjectBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Projects</h1>
        <p className="text-muted-foreground">Select a project to view its items</p>
      </div>

      {/* Project Management Tabs (global) */}
      <Card>
        <CardHeader>
          <CardTitle>Project Management</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="view" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="view">View Projects</TabsTrigger>
              <TabsTrigger value="manage">Manage Projects</TabsTrigger>
            </TabsList>

            <TabsContent value="view" className="mt-6">
              <div className="rounded-md border overflow-hidden">
                <div className="max-h-[600px] overflow-y-auto">
                  <Table>
                    <TableHeader className="sticky top-0 bg-background z-10">
                      <TableRow>
                        <TableHead>Project Code</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Default</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {projects.map((p) => (
                        <TableRow key={p.project_code}>
                          <TableCell className="font-medium">{p.project_code}</TableCell>
                          <TableCell>{p.project_name}</TableCell>
                          <TableCell>
                            <span className={"inline-flex items-center rounded px-2 py-1 text-xs font-medium " + (p.project_status === "ACTIVE" ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-800")}>
                              {p.project_status}
                            </span>
                          </TableCell>
                          <TableCell>
                            {p.is_default ? (
                              <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800">
                                Default
                              </span>
                            ) : (
                              <span className="text-sm text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                      {!projects.length && (
                        <TableRow>
                          <TableCell colSpan={4} className="h-24 text-center text-sm text-muted-foreground">
                            No projects found.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="manage" className="mt-6 space-y-6">
              <div className="rounded-md border p-4 space-y-3">
                <div className="text-sm font-medium">Create New Project</div>
                {createError && (
                  <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{createError}</div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Input
                    placeholder="Project Name"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                  />
                  <select
                    className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={newProjectStatus}
                    onChange={(e) => setNewProjectStatus(e.target.value)}
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                  <Button onClick={handleCreateProject} disabled={createBusy}>
                    {createBusy ? "Creating..." : "Create Project"}
                  </Button>
                </div>
              </div>

              <div className="rounded-md border overflow-hidden">
                <div className="max-h-[600px] overflow-y-auto">
                  <Table>
                    <TableHeader className="sticky top-0 bg-background z-10">
                      <TableRow>
                        <TableHead>Project Code</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Default</TableHead>
                        <TableHead className="w-[240px]">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {projects.map((p) => (
                        <TableRow key={p.project_code}>
                          <TableCell className="font-medium">{p.project_code}</TableCell>
                          <TableCell>{p.project_name}</TableCell>
                          <TableCell>
                            <span className={"inline-flex items-center rounded px-2 py-1 text-xs font-medium " + (p.project_status === "ACTIVE" ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-800")}>
                              {p.project_status}
                            </span>
                          </TableCell>
                          <TableCell>
                            {p.is_default ? (
                              <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800">
                                Default
                              </span>
                            ) : (
                              <span className="text-sm text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEditProject(p)}
                                title="Edit project name"
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit Name
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleToggleProjectStatus(p)}
                              >
                                {p.project_status === "ACTIVE" ? "Set INACTIVE" : "Set ACTIVE"}
                              </Button>
                              <Button
                                variant={p.is_default ? "default" : "outline"}
                                size="sm"
                                onClick={() => handleToggleDefaultProject(p)}
                              >
                                {p.is_default ? "Unset Default" : "Set Default"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {!projects.length && (
                        <TableRow>
                          <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                            No projects found.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Project Selector */}
      <Card>
        <CardHeader>
          <CardTitle>Select Project</CardTitle>
        </CardHeader>
        <CardContent>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="w-full justify-between">
                {selectedProject ? (
                  <span className="flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    {selectedProject.project_name} ({selectedProject.project_code})
                  </span>
                ) : (
                  "Choose a project..."
                )}
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-96">
              {projects.map((project) => (
                <DropdownMenuItem
                  key={project.project_code}
                  onClick={() => handleProjectSelect(project)}
                  className="cursor-pointer"
                >
                  <div className="flex flex-col">
                    <span className="font-medium">{project.project_name}</span>
                    <span className="text-sm text-muted-foreground">
                      {project.project_code} • {project.project_status}
                    </span>
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </CardContent>
      </Card>

      {/* Project Data Tabs */}
      {selectedProject && (
        <Card>
          <CardHeader>
            <CardTitle>
              Project Data for {selectedProject.project_name}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                ({selectedProject.project_code})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="items" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="items" className="flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  Items ({projectItems.length})
                </TabsTrigger>
                <TabsTrigger value="receipts" className="flex items-center gap-2">
                  <Receipt className="h-4 w-4" />
                  Receipts ({projectReceipts.length})
                </TabsTrigger>
                <TabsTrigger value="issues" className="flex items-center gap-2">
                  <Send className="h-4 w-4" />
                  Issues ({projectIssues.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="items" className="mt-6">
                {itemsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-sm text-muted-foreground">Loading items...</div>
                  </div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Part Number</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>UOM</TableHead>
                          <TableHead>Quantity</TableHead>
                          <TableHead>Item Group</TableHead>
                          <TableHead className="w-[50px]">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projectItems.map((item) => (
                          <TableRow key={item.part_number}>
                            <TableCell className="font-medium">{item.part_number}</TableCell>
                            <TableCell>{item.description}</TableCell>
                            <TableCell>{item.uom}</TableCell>
                            <TableCell>{item.quantity}</TableCell>
                            <TableCell>
                              <span className="inline-flex items-center rounded bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                                {item.item_groups?.name || "N/A"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" className="h-8 w-8 p-0">
                                    <span className="sr-only">Open menu</span>
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onClick={() => handleMoveItem(item)}
                                    className="cursor-pointer"
                                  >
                                    <Move className="mr-2 h-4 w-4" />
                                    Move to another project
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => handleEditItem(item)}
                                    className="cursor-pointer"
                                  >
                                    <Edit className="mr-2 h-4 w-4" />
                                    Edit item details
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                        {!projectItems.length && !itemsLoading && (
                          <TableRow>
                            <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                              No items found for this project.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="receipts" className="mt-6">
                {receiptsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-sm text-muted-foreground">Loading receipts...</div>
                  </div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Receipt ID</TableHead>
                          <TableHead>PO Number</TableHead>
                          <TableHead>PO Type</TableHead>
                          <TableHead>Part Number</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>Vendor</TableHead>
                          <TableHead>Quantity</TableHead>
                          <TableHead>IGP Number</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projectReceipts.map((receipt) => (
                          <TableRow key={receipt.receipt_id}>
                            <TableCell className="font-medium">{receipt.receipt_id}</TableCell>
                            <TableCell>{receipt.po_number}</TableCell>
                            <TableCell>
                              <span className="inline-flex items-center rounded bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                                {receipt.po_type}
                              </span>
                            </TableCell>
                            <TableCell className="font-medium">{receipt.part_number}</TableCell>
                            <TableCell>{receipt.items?.description || "N/A"}</TableCell>
                            <TableCell>{receipt.vendor_name || "N/A"}</TableCell>
                            <TableCell>{receipt.quantity}</TableCell>
                            <TableCell>{receipt.igp_number || "N/A"}</TableCell>
                          </TableRow>
                        ))}
                        {!projectReceipts.length && !receiptsLoading && (
                          <TableRow>
                            <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                              No receipts found for this project.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="issues" className="mt-6">
                {issuesLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-sm text-muted-foreground">Loading issues...</div>
                  </div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Issue ID</TableHead>
                          <TableHead>Issue Date</TableHead>
                          <TableHead>Part Number</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>Quantity</TableHead>
                          <TableHead>OGP Number</TableHead>
                          <TableHead>DC Number</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projectIssues.map((issue) => (
                          <TableRow key={issue.issue_id}>
                            <TableCell className="font-medium">{issue.issue_id}</TableCell>
                            <TableCell>{new Date(issue.issue_date).toLocaleDateString()}</TableCell>
                            <TableCell className="font-medium">{issue.part_number}</TableCell>
                            <TableCell>{issue.items?.description || "N/A"}</TableCell>
                            <TableCell>{issue.quantity}</TableCell>
                            <TableCell>{issue.ogp_number || "N/A"}</TableCell>
                            <TableCell>{issue.dc_number || "N/A"}</TableCell>
                          </TableRow>
                        ))}
                        {!projectIssues.length && !issuesLoading && (
                          <TableRow>
                            <TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">
                              No issues found for this project.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>

            </Tabs>
          </CardContent>
        </Card>
      )}

      {/* Move Item Modal */}
      <MoveItemModal
        open={moveModalOpen}
        onClose={() => {
          setMoveModalOpen(false);
          setSelectedItemForMove(null);
        }}
        item={selectedItemForMove}
        currentProjectCode={selectedProject?.project_code || ""}
        onItemMoved={handleItemMoved}
      />

      {/* Edit Project Name Modal */}
      <Dialog open={editProjectModalOpen} onOpenChange={(open) => {
        if (!open) {
          handleCloseEditProject();
        } else {
          setEditProjectModalOpen(true);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Project Name</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {editProjectError && (
              <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">
                {editProjectError}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="edit-project-code">Project Code</Label>
              <Input
                id="edit-project-code"
                value={editingProject?.project_code || ""}
                disabled
                className="bg-muted"
              />
              <p className="text-xs text-muted-foreground">Project code cannot be changed</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-project-name">Project Name</Label>
              <Input
                id="edit-project-name"
                value={editProjectName}
                onChange={(e) => setEditProjectName(e.target.value)}
                placeholder="Enter project name"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !editProjectBusy) {
                    handleSaveProjectName();
                  }
                }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={handleCloseEditProject}
                disabled={editProjectBusy}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveProjectName}
                disabled={editProjectBusy || !editProjectName.trim()}
              >
                {editProjectBusy ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}

