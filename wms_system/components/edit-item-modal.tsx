"use client";

import { useEffect, useState } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { logFieldChange } from "@/lib/utils/auditLogger";
import { toast } from "sonner";

type EditItemModalProps = {
  open: boolean;
  onClose: () => void;
  onItemUpdated?: () => void;
  item: {
    id?: number;
    part_number: string;
    description: string;
    uom: string;
    quantity: number;
    item_group_id?: number | null;
    project_code?: string | null;
    item_location?: string | null;
  } | null;
};

async function fetchItemGroups() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("item_groups")
    .select("item_group_id, name")
    .order("name", { ascending: true });
  if (error) {
    console.error("Error fetching item groups:", error);
    return [] as { item_group_id: number; name: string }[];
  }
  return (data as { item_group_id: number; name: string }[]) ?? [];
}

async function fetchProjects() {
  const supabase = await createClient();
  const { data, error} = await supabase
    .from("projects")
    .select("project_code, project_name, project_status")
    .order("project_name", { ascending: true });
  if (error) {
    console.error("Error fetching projects:", error);
    return [] as { project_code: string; project_name: string; project_status?: string }[];
  }
  return (data as { project_code: string; project_name: string; project_status?: string }[]) ?? [];
}

export function EditItemModal({ open, onClose, onItemUpdated, item }: EditItemModalProps) {
  const [itemGroups, setItemGroups] = useState<{ item_group_id: number; name: string }[]>([]);
  const [projects, setProjects] = useState<{ project_code: string; project_name: string; project_status?: string }[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        setLoadingGroups(true);
        setGroupsError(null);
        const groups = await fetchItemGroups();
        if (!cancelled) setItemGroups(groups);
      } catch (e: unknown) {
        if (!cancelled) setGroupsError(e instanceof Error ? e.message : "Failed to load item groups");
      } finally {
        if (!cancelled) setLoadingGroups(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        setLoadingProjects(true);
        setProjectsError(null);
        const projs = await fetchProjects();
        if (!cancelled) setProjects(projs);
      } catch (e: unknown) {
        if (!cancelled) setProjectsError(e instanceof Error ? e.message : "Failed to load projects");
      } finally {
        if (!cancelled) setLoadingProjects(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open]);

  if (!open || !item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Edit Item</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            <Formik
              enableReinitialize
              initialValues={{
                partNumber: item.part_number,
                description: item.description,
                unitOfMeasurement: item.uom,
                quantity: String(item.quantity ?? 0),
                itemGroupId: item.item_group_id ?? "",
                projectCode: item.project_code ?? "",
                itemLocation: item.item_location ?? "",
                auditNotes: "",
              }}
              validate={(values) => {
                const errors: Record<string, string> = {};
                if (!values.description) errors.description = "Required";
                if (!values.unitOfMeasurement) errors.unitOfMeasurement = "Required";
                if (values.quantity === "" || Number.isNaN(Number(values.quantity)) || Number(values.quantity) < 0) {
                  errors.quantity = "Must be a non-negative number";
                }
                return errors;
              }}
              onSubmit={async (values, { setSubmitting }) => {
                try {
                  setGeneralError(null);
                  const supabase = await createClient();
                  
                  // Check for unique constraint violation BEFORE updating
                  // The constraint is on (part_number, project_code)
                  const newProjectCode = values.projectCode || null;
                  const newPartNumber = item.part_number; // Part number can't be changed
                  
                  // Check if another item with same part_number and project_code exists (excluding current item)
                  let checkQuery = supabase
                    .from("items")
                    .select("id, part_number, project_code")
                    .eq("part_number", newPartNumber);
                  
                  // Handle null project_code comparison properly
                  if (newProjectCode === null) {
                    checkQuery = checkQuery.is("project_code", null);
                  } else {
                    checkQuery = checkQuery.eq("project_code", newProjectCode);
                  }
                  
                  const { data: existingItems, error: checkError } = await checkQuery;
                  
                  if (checkError) {
                    setGeneralError(checkError.message || "Failed to validate update");
                    return;
                  }
                  
                  // Filter out the current item being edited
                  const conflictingItem = existingItems?.find(
                    (i) => i.id !== item.id
                  );
                  
                  if (conflictingItem) {
                    setGeneralError(
                      `An item with part number "${newPartNumber}" and the selected project already exists. Please choose a different project or part number.`
                    );
                    return;
                  }
                  
                  const payload: Record<string, string | number | null> = {
                    description: values.description,
                    uom: values.unitOfMeasurement,
                    quantity: Number(values.quantity),
                    project_code: newProjectCode,
                  };
                  
                  // Only update item_location if it was explicitly changed
                  // Preserve the original location if field is left blank/unchanged
                  const originalLocation = item.item_location || "";
                  const newLocation = values.itemLocation.trim();
                  
                  // Only update if the value actually changed from the original
                  // Treat empty string and null as equivalent for comparison
                  const originalNormalized = originalLocation.trim();
                  if (newLocation !== originalNormalized) {
                    // User changed the location - update it (empty string becomes null)
                    payload.item_location = newLocation || null;
                  }
                  // If unchanged, don't include item_location in payload to preserve existing value
                  
                  if (values.itemGroupId === "" || values.itemGroupId === null) {
                    payload.item_group_id = null;
                  } else if (!Number.isNaN(Number(values.itemGroupId))) {
                    payload.item_group_id = Number(values.itemGroupId);
                  }

                  // Use id if available, otherwise fall back to part_number and original project_code
                  let updateQuery = supabase.from("items").update(payload);
                  
                  if (item.id) {
                    updateQuery = updateQuery.eq("id", item.id);
                  } else {
                    // Fallback: use part_number and original project_code to uniquely identify
                    updateQuery = updateQuery.eq("part_number", item.part_number);
                    if (item.project_code === null) {
                      updateQuery = updateQuery.is("project_code", null);
                    } else {
                      updateQuery = updateQuery.eq("project_code", item.project_code);
                    }
                  }

                  const { error } = await updateQuery;

                  if (error) {
                    // Handle unique constraint violation with a user-friendly message
                    if (error.code === '23505') {
                      setGeneralError(
                        `An item with part number "${item.part_number}" and the selected project already exists. Please choose a different project.`
                      );
                    } else {
                      setGeneralError(error.message || "Failed to update item");
                    }
                    return;
                  }

                  // Direct quantity edits bypass the receipt/issue flow entirely, so they
                  // wouldn't otherwise appear anywhere in the audit trail or item history.
                  // Log it explicitly whenever the quantity actually changed.
                  const newQuantity = Number(values.quantity);
                  const oldQuantity = item.quantity;
                  if (item.id && newQuantity !== oldQuantity) {
                    const customReason = values.auditNotes.trim();
                    await logFieldChange({
                      document_type: "ITEM",
                      document_id: item.id,
                      change_type: "HEADER",
                      field_name: "quantity",
                      old_value: String(oldQuantity),
                      new_value: String(newQuantity),
                      notes: customReason || "Manual quantity adjustment via Edit Item (no receipt/issue)",
                    });
                  }

                  toast.success("Item updated successfully");
                  onClose();
                  onItemUpdated?.();
                } catch (e: unknown) {
                  setGeneralError(e instanceof Error ? e.message : "Unexpected error");
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {({ isSubmitting, values }) => (
                <Form className="space-y-6">
                  {generalError && (
                    <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md">
                      {generalError}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="partNumber">Part Number</Label>
                    <Field id="partNumber" name="partNumber" as={Input} disabled />
                    <p className="text-xs text-muted-foreground">Part number cannot be changed</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Field id="description" name="description" as={Input} />
                    <ErrorMessage name="description" component="p" className="text-sm text-red-600" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="unitOfMeasurement">Unit of Measurement</Label>
                      <Field id="unitOfMeasurement" name="unitOfMeasurement" as={Input} />
                      <ErrorMessage name="unitOfMeasurement" component="p" className="text-sm text-red-600" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="quantity">Quantity</Label>
                      <Field id="quantity" name="quantity" as={Input} type="number" min="0" />
                      <ErrorMessage name="quantity" component="p" className="text-sm text-red-600" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="itemLocation">Item Location (Optional)</Label>
                    <Field id="itemLocation" name="itemLocation" as={Input} placeholder="e.g. A1-B2-C3, Warehouse Zone 1" />
                    <ErrorMessage name="itemLocation" component="p" className="text-sm text-red-600" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="itemGroupId">Item Group</Label>
                      <Field
                        id="itemGroupId"
                        name="itemGroupId"
                        as="select"
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="">
                          {loadingGroups ? "Loading..." : "Unset / Select item group"}
                        </option>
                        {itemGroups.map((g) => (
                          <option key={g.item_group_id} value={g.item_group_id}>
                            {g.name}
                          </option>
                        ))}
                      </Field>
                      {groupsError && (
                        <p className="text-sm text-red-600">{groupsError}</p>
                      )}
                      <div className="pt-1 text-xs text-muted-foreground">
                        Current:
                        <span className="ml-2 inline-flex items-center rounded bg-blue-100 px-2 py-0.5 font-medium text-blue-800">
                          {(() => {
                            const gid = values.itemGroupId;
                            const name = itemGroups.find((g) => String(g.item_group_id) === String(gid))?.name;
                            return name || "None";
                          })()}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="projectCode">Project</Label>
                      <Field
                        id="projectCode"
                        name="projectCode"
                        as="select"
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="">
                          {loadingProjects ? "Loading..." : "Unset / Select project"}
                        </option>
                        {projects.map((p) => (
                          <option key={p.project_code} value={p.project_code}>
                            {p.project_name}
                          </option>
                        ))}
                      </Field>
                      {projectsError && (
                        <p className="text-sm text-red-600">{projectsError}</p>
                      )}
                      <div className="pt-1 text-xs text-muted-foreground">
                        Current:
                        <span className="ml-2 inline-flex items-center rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-800">
                          {(() => {
                            const code = values.projectCode;
                            const name = projects.find((p) => String(p.project_code) === String(code))?.project_name;
                            return name || "None";
                          })()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="auditNotes">Reason / Notes for Edit (Optional)</Label>
                    <Field
                      id="auditNotes"
                      name="auditNotes"
                      as="textarea"
                      rows={2}
                      placeholder="e.g. Physical stock count correction, damaged item write-off..."
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <p className="text-xs text-muted-foreground">
                      Recorded in Audit Logs &amp; Item History when quantity is modified.
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? "Saving..." : "Save Changes"}
                    </Button>
                    <Button type="button" variant="outline" onClick={onClose}>
                      Cancel
                    </Button>
                  </div>
                </Form>
              )}
            </Formik>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default EditItemModal;


