"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Package, Move } from "lucide-react";

type Project = {
  project_code: string;
  project_name: string;
  project_status: string;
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

interface MoveItemModalProps {
  open: boolean;
  onClose: () => void;
  item: ProjectItem | null;
  currentProjectCode: string;
  onItemMoved: () => void;
}

export function MoveItemModal({
  open,
  onClose,
  item,
  currentProjectCode,
  onItemMoved,
}: MoveItemModalProps) {
  const [targetProjectCode, setTargetProjectCode] = useState<string>("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [projectsLoading, setProjectsLoading] = useState(false);

  const fetchProjects = useCallback(async () => {
    try {
      setProjectsLoading(true);
      const supabase = await createClient();
      
      const { data, error } = await supabase
        .from("Projects")
        .select("project_code, project_name, project_status")
        .neq("project_code", currentProjectCode) // Exclude current project
        .eq("project_status", "ACTIVE") // Only show active projects
        .order("project_name", { ascending: true });

      if (error) {
        throw error;
      }

      setProjects(data || []);
    } catch (err: unknown) {
      console.error("Error fetching projects:", err);
      toast.error("Failed to load projects");
    } finally {
      setProjectsLoading(false);
    }
  }, [currentProjectCode]);

  // Fetch available projects when modal opens
  useEffect(() => {
    if (open) {
      fetchProjects();
    }
  }, [open, fetchProjects]);

  const handleMove = async () => {
    if (!item || !targetProjectCode) {
      toast.error("Please select a target project");
      return;
    }

    try {
      setLoading(true);
      const supabase = await createClient();

      // Update the item's project_code
      const { error } = await supabase
        .from("items")
        .update({ project_code: targetProjectCode })
        .eq("part_number", item.part_number);

      if (error) {
        throw error;
      }

      toast.success(`Item ${item.part_number} moved successfully`);
      onItemMoved();
      onClose();
      setTargetProjectCode("");
    } catch (err: unknown) {
      console.error("Error moving item:", err);
      toast.error("Failed to move item");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setTargetProjectCode("");
    onClose();
  };

  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Move className="h-5 w-5" />
            Move Item to Another Project
          </DialogTitle>
          <DialogDescription>
            Move <strong>{item.part_number}</strong> to a different project.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Current Item Info */}
          <div className="rounded-lg border p-4 bg-muted/50">
            <h4 className="font-medium mb-3 flex items-center gap-2">
              <Package className="h-4 w-4" />
              Current Item Details
            </h4>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <Label className="text-muted-foreground">Part Number</Label>
                <p className="font-medium">{item.part_number}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Description</Label>
                <p className="font-medium">{item.description}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">UOM</Label>
                <p className="font-medium">{item.uom}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Quantity</Label>
                <p className="font-medium">{item.quantity}</p>
              </div>
              <div className="col-span-2">
                <Label className="text-muted-foreground">Item Group</Label>
                <p className="font-medium">{item.item_groups?.name || "N/A"}</p>
              </div>
            </div>
          </div>

          {/* Target Project Selection */}
          <div className="space-y-2">
            <Label htmlFor="target-project">Select Target Project</Label>
            <Select
              value={targetProjectCode}
              onValueChange={setTargetProjectCode}
              disabled={projectsLoading}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choose a project..." />
              </SelectTrigger>
              <SelectContent>
                {projects.map((project) => (
                  <SelectItem key={project.project_code} value={project.project_code}>
                    <div className="flex flex-col">
                      <span className="font-medium">{project.project_name}</span>
                      <span className="text-sm text-muted-foreground">
                        {project.project_code}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {projectsLoading && (
              <p className="text-sm text-muted-foreground">Loading projects...</p>
            )}
            {!projectsLoading && projects.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No other active projects available.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button 
            onClick={handleMove} 
            disabled={loading || !targetProjectCode || projectsLoading}
            className="min-w-[100px]"
          >
            {loading ? "Moving..." : "Move Item"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
