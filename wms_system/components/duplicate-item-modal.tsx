"use client";

import { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

type DuplicateItemModalProps = {
  open: boolean;
  onClose: () => void;
  onItemDuplicated?: () => void;
  item: {
    part_number: string;
    description: string;
    uom: string;
    quantity: number;
    item_group_id: number | null;
    item_location: string | null;
    project_code: string | null;
  } | null;
};

export function DuplicateItemModal({ open, onClose, onItemDuplicated, item }: DuplicateItemModalProps) {
  const [projects, setProjects] = useState<Array<{ project_code: number; project_name: string }>>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [selectedProjectCode, setSelectedProjectCode] = useState("");
  const [projectSearch, setProjectSearch] = useState("");
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSelectedProjectCode("");
      setProjectSearch("");
      setProjectDropdownOpen(false);
      setError(null);
      setBusy(false);
      return;
    }

    // Load projects when modal opens
    (async () => {
      try {
        setLoadingProjects(true);
        const supabase = await createClient();
        const { data, error } = await supabase
          .from("projects")
          .select("project_code, project_name")
          .order("project_name", { ascending: true });
        
        if (error) throw error;
        setProjects((data || []) as Array<{ project_code: number; project_name: string }>);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Failed to load projects");
        toast.error("Failed to load projects");
      } finally {
        setLoadingProjects(false);
      }
    })();
  }, [open]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.project-dropdown-container')) {
        setProjectDropdownOpen(false);
      }
    };
    if (projectDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [projectDropdownOpen]);

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(p =>
      String(p.project_code).toLowerCase().includes(q) ||
      (p.project_name || "").toLowerCase().includes(q)
    );
  }, [projects, projectSearch]);

  const selectedProject = projects.find(p => String(p.project_code) === selectedProjectCode);

  const canDuplicate = !busy && !!selectedProjectCode && !!item;

  if (!open || !item) return null;

  const handleDuplicate = async () => {
    if (!selectedProjectCode || !item) return;

    try {
      setError(null);
      setBusy(true);
      const supabase = await createClient();

      // Check if item with same part_number already exists for the selected project
      const { data: existing, error: checkError } = await supabase
        .from("items")
        .select("id")
        .eq("part_number", item.part_number)
        .eq("project_code", Number(selectedProjectCode))
        .maybeSingle();

      if (checkError) throw checkError;

      if (existing) {
        setError(`Item with part number "${item.part_number}" already exists for the selected project.`);
        toast.error("Item already exists for this project");
        setBusy(false);
        return;
      }

      // Create duplicate with new project_code
      const { error: insertError } = await supabase
        .from("items")
        .insert({
          part_number: item.part_number,
          description: item.description,
          uom: item.uom,
          quantity: item.quantity,
          item_group_id: item.item_group_id,
          item_location: item.item_location,
          project_code: Number(selectedProjectCode),
        });

      if (insertError) {
        if (insertError.code === '23505') {
          setError(`Item with part number "${item.part_number}" already exists for the selected project.`);
          toast.error("Item already exists for this project");
        } else {
          setError(insertError.message || "Failed to duplicate item");
          toast.error(insertError.message || "Failed to duplicate item");
        }
        setBusy(false);
        return;
      }

      toast.success(`Item duplicated to ${selectedProject?.project_name || selectedProjectCode} successfully`);
      setBusy(false);
      onItemDuplicated?.();
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to duplicate item");
      toast.error(e instanceof Error ? e.message : "Failed to duplicate item");
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Duplicate Item to Another Project</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>
            )}

            <div className="space-y-4">
              <div>
                <Label className="text-sm font-medium text-muted-foreground">Item Details</Label>
                <div className="mt-2 space-y-2 rounded-md border p-3 bg-muted/50">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Part Number:</span>
                    <span className="text-sm font-medium">{item.part_number}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Description:</span>
                    <span className="text-sm">{item.description}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">UOM:</span>
                    <span className="text-sm">{item.uom}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Quantity:</span>
                    <span className="text-sm">{item.quantity}</span>
                  </div>
                  {item.item_location && (
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Location:</span>
                      <span className="text-sm">{item.item_location}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1 relative project-dropdown-container">
                <Label htmlFor="projectCode">Select Target Project *</Label>
                <div className="relative">
                  <Input
                    id="projectCode"
                    className="h-9 w-full rounded-md border border-input bg-background px-3 pr-8 text-sm"
                    placeholder="Search or select a project"
                    value={projectDropdownOpen ? projectSearch : (selectedProject ? `${selectedProject.project_name} (${selectedProject.project_code})` : "")}
                    onChange={(e) => {
                      const value = e.target.value;
                      setProjectSearch(value);
                      if (!value.trim()) {
                        setSelectedProjectCode("");
                        setProjectDropdownOpen(false);
                      } else {
                        setProjectDropdownOpen(true);
                      }
                    }}
                    onFocus={() => {
                      setProjectDropdownOpen(true);
                      setProjectSearch("");
                    }}
                    onBlur={(e) => {
                      // Delay closing to allow click events on dropdown items
                      const target = e.currentTarget;
                      setTimeout(() => {
                        if (target && !target.contains(document.activeElement)) {
                          setProjectDropdownOpen(false);
                        }
                      }, 200);
                    }}
                    disabled={loadingProjects || busy}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck="false"
                  />
                  {selectedProjectCode && !projectDropdownOpen && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedProjectCode("");
                        setProjectSearch("");
                        setProjectDropdownOpen(false);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      tabIndex={-1}
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                  {projectDropdownOpen && filteredProjects.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg max-h-60 overflow-y-auto">
                      {filteredProjects.map(p => (
                        <div
                          key={p.project_code}
                          className="px-4 py-2 hover:bg-accent cursor-pointer border-b last:border-b-0 text-sm"
                          onMouseDown={(e) => {
                            e.preventDefault(); // Prevent input blur before click
                          }}
                          onClick={() => {
                            setSelectedProjectCode(String(p.project_code));
                            setProjectSearch("");
                            setProjectDropdownOpen(false);
                          }}
                        >
                          <div className="font-medium">{p.project_name || p.project_code}</div>
                          <div className="text-xs text-muted-foreground">Code: {p.project_code}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {projectDropdownOpen && filteredProjects.length === 0 && projectSearch && (
                    <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg p-4 text-sm text-muted-foreground text-center">
                      No projects found
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4">
                <Button variant="outline" onClick={onClose} disabled={busy}>
                  Cancel
                </Button>
                <Button onClick={handleDuplicate} disabled={!canDuplicate}>
                  {busy ? "Duplicating..." : "Duplicate Item"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default DuplicateItemModal;

