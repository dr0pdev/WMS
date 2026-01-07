"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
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
  const [quantityToMove, setQuantityToMove] = useState<number>(0);

  const fetchProjects = useCallback(async () => {
    try {
      setProjectsLoading(true);
      const supabase = await createClient();
      
      const { data, error } = await supabase
        .from("projects")
        .select("project_code, project_name, project_status")
        .neq("project_code", Number(currentProjectCode)) // Exclude current project
        .eq("project_status", "ACTIVE") // Only show active projects
        .order("project_name", { ascending: true });

      if (error) {
        throw error;
      }

      setProjects((data || []).map(p => ({
        ...p,
        project_code: String(p.project_code)
      })));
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
      // Initialize quantity to move with current item quantity
      setQuantityToMove(item?.quantity || 0);
    }
  }, [open, fetchProjects, item]);

  const handleMove = async () => {
    if (!item || !targetProjectCode) {
      toast.error("Please select a target project");
      return;
    }

    if (quantityToMove <= 0) {
      toast.error("Quantity to move must be greater than 0");
      return;
    }

    if (quantityToMove > item.quantity) {
      toast.error("Quantity to move cannot exceed available quantity");
      return;
    }

    try {
      setLoading(true);
      const supabase = await createClient();

      // Get project names for receipt/issue notes
      const [sourceProjectData, targetProjectData] = await Promise.all([
        supabase
          .from("projects")
          .select("project_code, project_name")
          .eq("project_code", Number(currentProjectCode))
          .single(),
        supabase
          .from("projects")
          .select("project_code, project_name")
          .eq("project_code", Number(targetProjectCode))
          .single(),
      ]);

      if (sourceProjectData.error) throw sourceProjectData.error;
      if (targetProjectData.error) throw targetProjectData.error;

      const sourceProjectName = sourceProjectData.data?.project_name || currentProjectCode;
      const targetProjectName = targetProjectData.data?.project_name || targetProjectCode;

      // Get the current item ID in source project
      const { data: sourceItem, error: sourceError } = await supabase
        .from("items")
        .select("id, item_group_id, item_location")
        .eq("part_number", item.part_number)
        .eq("project_code", Number(currentProjectCode))
        .single();

      if (sourceError) throw sourceError;

      let targetItemId: number;
      const sourceItemId: number = sourceItem.id;

      if (quantityToMove === item.quantity) {
        // Moving all quantity - check if item already exists in target project
        const { data: existingTargetItem, error: checkError } = await supabase
          .from("items")
          .select("id, quantity")
          .eq("part_number", item.part_number)
          .eq("project_code", Number(targetProjectCode))
          .maybeSingle();

        if (checkError) throw checkError;

        if (existingTargetItem) {
          // Item exists in target - add quantity and set source item quantity to 0
          // Don't delete source item as it may have foreign key references (receipt_lines, etc.)
          const { error: updateTargetError } = await supabase
            .from("items")
            .update({ quantity: existingTargetItem.quantity + quantityToMove })
            .eq("id", existingTargetItem.id);

          if (updateTargetError) throw updateTargetError;

          // Set source item quantity to 0 instead of deleting (preserves foreign key references)
          const { error: updateSourceError } = await supabase
            .from("items")
            .update({ quantity: 0 })
            .eq("id", sourceItem.id);

          if (updateSourceError) throw updateSourceError;

          targetItemId = existingTargetItem.id;
        } else {
          // No item in target - just update project_code
          const { error } = await supabase
            .from("items")
            .update({ project_code: Number(targetProjectCode) })
            .eq("id", sourceItem.id);

          if (error) throw error;

          targetItemId = sourceItem.id;
        }
      } else {
        // Moving partial quantity - need to split
        // 1. Reduce quantity in source project
        const { error: updateError } = await supabase
          .from("items")
          .update({ quantity: item.quantity - quantityToMove })
          .eq("id", sourceItem.id);

        if (updateError) throw updateError;

        // 2. Check if item already exists in target project
        const { data: targetItem, error: targetCheckError } = await supabase
          .from("items")
          .select("id, quantity")
          .eq("part_number", item.part_number)
          .eq("project_code", Number(targetProjectCode))
          .maybeSingle();

        if (targetCheckError) throw targetCheckError;

        if (targetItem) {
          // Item exists in target - add to quantity
          const { error: updateTargetError } = await supabase
            .from("items")
            .update({ quantity: targetItem.quantity + quantityToMove })
            .eq("id", targetItem.id);

          if (updateTargetError) throw updateTargetError;

          targetItemId = targetItem.id;
        } else {
          // Create new item in target project
          const { data: newTargetItem, error: insertError } = await supabase
            .from("items")
            .insert({
              part_number: item.part_number,
              description: item.description,
              uom: item.uom,
              quantity: quantityToMove,
              item_group_id: sourceItem.item_group_id,
              project_code: Number(targetProjectCode),
              item_location: sourceItem.item_location,
            })
            .select("id")
            .single();

          if (insertError) throw insertError;
          if (!newTargetItem) throw new Error("Failed to create target item");

          targetItemId = newTargetItem.id;
        }
      }

      // Now create receipt and issue records for the transfer
      // 1. Create receipt header for destination project (receiving the item)
      const { data: receiptHeader, error: receiptHeaderError } = await supabase
        .from("receipt_headers")
        .insert({
          project_code: Number(targetProjectCode),
          po_type: "TRANSFER",
          notes: `Transfer from Project ${currentProjectCode} (${sourceProjectName})`,
        })
        .select("receipt_id")
        .single();

      if (receiptHeaderError) throw receiptHeaderError;
      if (!receiptHeader) throw new Error("Failed to create receipt header");

      // 2. Create receipt line for destination project
      const { error: receiptLineError } = await supabase
        .from("receipt_lines")
        .insert({
          receipt_id: receiptHeader.receipt_id,
          item_id: targetItemId,
          quantity: quantityToMove,
        });

      if (receiptLineError) throw receiptLineError;

      // 3. Create issue header for source project (issuing the item out)
      const today = new Date().toISOString().slice(0, 10);
      const { data: issueHeader, error: issueHeaderError } = await supabase
        .from("issues_headers")
        .insert({
          project_code: Number(currentProjectCode),
          issue_date: today,
          notes: `Transfer to Project ${targetProjectCode} (${targetProjectName})`,
        })
        .select("issue_id")
        .single();

      if (issueHeaderError) throw issueHeaderError;
      if (!issueHeader) throw new Error("Failed to create issue header");

      // 4. Create issue line for source project
      const { error: issueLineError } = await supabase
        .from("issues_lines")
        .insert({
          issue_id: issueHeader.issue_id,
          item_id: sourceItemId,
          quantity: quantityToMove,
        });

      if (issueLineError) throw issueLineError;

      toast.success(`${quantityToMove} unit(s) of ${item.part_number} moved successfully. Receipt #${receiptHeader.receipt_id} and Issue #${issueHeader.issue_id} created.`);
      onItemMoved();
      onClose();
      setTargetProjectCode("");
      setQuantityToMove(0);
    } catch (err: unknown) {
      console.error("Error moving item:", err);
      
      // Extract error message from Supabase error or generic error
      let errorMessage = "Failed to move item";
      if (err instanceof Error) {
        errorMessage = err.message;
      } else if (err && typeof err === 'object' && 'message' in err) {
        errorMessage = String(err.message);
      } else if (err && typeof err === 'object' && 'code' in err) {
        // Supabase error with code
        const code = String(err.code);
        if (code === '23505') {
          errorMessage = "An item with this part number already exists in the target project";
        } else if (code === '23503') {
          errorMessage = "Invalid project or item reference";
        } else {
          errorMessage = `Database error: ${code}`;
        }
      }
      
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setTargetProjectCode("");
    setQuantityToMove(0);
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
                <Label className="text-muted-foreground">Available Quantity</Label>
                <p className="font-medium">{item.quantity}</p>
              </div>
              <div className="col-span-2">
                <Label className="text-muted-foreground">Item Group</Label>
                <p className="font-medium">{item.item_groups?.name || "N/A"}</p>
              </div>
            </div>
          </div>

          {/* Quantity to Move */}
          <div className="space-y-2">
            <Label htmlFor="quantity">Quantity to Move</Label>
            <Input
              id="quantity"
              type="number"
              min="1"
              max={item.quantity}
              value={quantityToMove}
              onChange={(e) => setQuantityToMove(Number(e.target.value))}
              placeholder="Enter quantity"
            />
            {quantityToMove > item.quantity && (
              <p className="text-sm text-destructive">
                Cannot exceed available quantity ({item.quantity})
              </p>
            )}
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
            disabled={loading || !targetProjectCode || projectsLoading || quantityToMove <= 0 || quantityToMove > item.quantity}
            className="min-w-[100px]"
          >
            {loading ? "Moving..." : "Move Item"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
