"use client";

import { useEffect, useState } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

type AddItemModalProps = {
  open: boolean;
  onClose: () => void;
  onItemAdded?: () => void;
};

async function fetchItemGroups() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("item_groups")
    .select("item_group_id, name, is_default")
    .order("name", { ascending: true });
  if (error) {
    console.error("Error fetching item groups:", error);
    return [];
  }
  return data;
}

async function fetchProjects() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("project_code, project_name, project_status, is_default")
    .order("project_name", { ascending: true });
  if (error) {
    console.error("Error fetching projects:", error);
    return [];
  }
  return data;
}

export function AddItemModal({ open, onClose, onItemAdded }: AddItemModalProps) {
  const router = useRouter();
  const [itemGroups, setItemGroups] = useState<{ item_group_id: number; name: string; is_default?: boolean | null }[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [groupsLoaded, setGroupsLoaded] = useState(false);
  const [projects, setProjects] = useState<{ project_code: string; project_name: string; project_status?: string; is_default?: boolean | null }[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [defaultProjectCode, setDefaultProjectCode] = useState<string>("");
  const [defaultItemGroupId, setDefaultItemGroupId] = useState<string>("");

  useEffect(() => {
    if (!open || groupsLoaded) return;
    let isCancelled = false;
    const load = async () => {
      setLoadingGroups(true);
      setGroupsError(null);
      const groups = await fetchItemGroups();
      if (!isCancelled) {
        const groupsData = Array.isArray(groups) ? groups : [];
        setItemGroups(groupsData);
        // Find and set the default item group ID
        const defaultGroup = groupsData.find(g => g.is_default === true);
        if (defaultGroup) {
          setDefaultItemGroupId(String(defaultGroup.item_group_id));
        } else {
          setDefaultItemGroupId("");
        }
        setLoadingGroups(false);
        setGroupsLoaded(true);
      }
    };
    load();
    return () => {
      isCancelled = true;
    };
  }, [open, groupsLoaded]);

  useEffect(() => {
    if (!open || projectsLoaded) return;
    let isCancelled = false;
    const load = async () => {
      setLoadingProjects(true);
      setProjectsError(null);
      const data = await fetchProjects();
      if (!isCancelled) {
        const projectsData = Array.isArray(data) ? data : [];
        setProjects(projectsData);
        // Find and set the default project code
        const defaultProject = projectsData.find(p => p.is_default === true);
        if (defaultProject) {
          setDefaultProjectCode(String(defaultProject.project_code));
        } else {
          setDefaultProjectCode("");
        }
        setLoadingProjects(false);
        setProjectsLoaded(true);
      }
    };
    load();
    return () => {
      isCancelled = true;
    };
  }, [open, projectsLoaded]);

  useEffect(() => {
    if (!open) {
      // Reset loaded flags when modal closes so it reloads on next open
      setGroupsLoaded(false);
      setProjectsLoaded(false);
      setDefaultProjectCode("");
      setDefaultItemGroupId("");
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Add Item</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            <Formik
              enableReinitialize
              initialValues={{
                partNumber: "",
                description: "",
                unitOfMeasurement: "Nos",
                itemGroup: defaultItemGroupId ? (() => {
                  const defaultGroup = itemGroups.find(g => String(g.item_group_id) === defaultItemGroupId);
                  return defaultGroup?.name || "";
                })() : "",
                projectCode: defaultProjectCode,
                quantity: "1",
                itemLocation: "",
                hasSerials: false,
              }}
              validate={(values) => {
                const errors: Record<string, string> = {};
                if (!values.partNumber) errors.partNumber = "Required";
                if (!values.description) errors.description = "Required";
                if (!values.unitOfMeasurement) errors.unitOfMeasurement = "Required";
                if (!values.itemGroup) errors.itemGroup = "Required";
                if (!values.quantity) {
                  errors.quantity = "Required";
                } else if (Number.isNaN(Number(values.quantity)) || Number(values.quantity) < 0) {
                  errors.quantity = "Must be a non-negative number";
                }
                return errors;
              }}
              onSubmit={async (values, { setSubmitting, resetForm, setFieldError }) => {
                try {
                  setGeneralError(null);
                  const supabase = await createClient();
                  
                  // Find the selected item group ID
                  const selectedGroup = itemGroups.find(group => group.name === values.itemGroup);
                  if (!selectedGroup) {
                    setFieldError("itemGroup", "Selected item group not found");
                    return;
                  }

                  // Insert the new item
                  const { data, error } = await supabase
                    .from("items")
                    .insert({
                      part_number: values.partNumber.toUpperCase(),
                      description: values.description,
                      uom: values.unitOfMeasurement,
                      item_group_id: selectedGroup.item_group_id,
                      project_code: values.projectCode || null,
                      quantity: Number(values.quantity),
                      item_location: values.itemLocation || null
                    })
                    .select();

                  if (error) {
                    console.error("Error inserting item:", error);
                    if (error.code === '23505') { // Unique constraint violation on (part_number, project_code)
                      if (values.projectCode) {
                        setFieldError("partNumber", `Part number already exists for this project`);
                      } else {
                        setFieldError("partNumber", "Part number already exists for items without a project");
                      }
                    } else {
                      setGeneralError(error.message || "Failed to save item");
                    }
                    return;
                  }

                  // After item insert, optionally create placeholder serial rows equal to quantity
                  const quantityNum = Number(values.quantity);
                  if (values.hasSerials && quantityNum > 0 && data && data[0]?.id) {
                    const serialRows: { item_id: number; serial_number: string | null; project_code: number | null }[] = Array.from(
                      { length: quantityNum },
                      () => ({ 
                        item_id: data[0].id, 
                        serial_number: null,
                        project_code: values.projectCode ? Number(values.projectCode) : null
                      })
                    );

                    const { error: serialsError } = await supabase
                      .from("item_serials")
                      .insert(serialRows);

                    if (serialsError) {
                      console.error("Error inserting item serials:", serialsError);
                      setGeneralError(serialsError.message || "Failed to create item serials");
                      return;
                    }
                  }

                  console.log("Item saved successfully:", data);
                  toast.success("Item added successfully");
                  resetForm({
                    values: {
                      partNumber: "",
                      description: "",
                      unitOfMeasurement: "Nos",
                      itemGroup: defaultItemGroupId ? (() => {
                        const defaultGroup = itemGroups.find(g => String(g.item_group_id) === defaultItemGroupId);
                        return defaultGroup?.name || "";
                      })() : "",
                      projectCode: defaultProjectCode,
                      quantity: "1",
                      itemLocation: "",
                      hasSerials: false,
                    }
                  });
                  onClose();
                  onItemAdded?.();
                  router.refresh();
                } catch (error: unknown) {
                  console.error("Unexpected error:", error);
                  setGeneralError("An unexpected error occurred");
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {({ isSubmitting }) => (
                <Form className="space-y-6">
                  {generalError && (
                    <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md">
                      {generalError}
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="partNumber">Part Number</Label>
                    <Field id="partNumber" name="partNumber" as={Input} placeholder="e.g. PN-1001" />
                    <ErrorMessage name="partNumber" component="p" className="text-sm text-red-600" />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Field id="description" name="description" as={Input} placeholder="Brief description" />
                    <ErrorMessage name="description" component="p" className="text-sm text-red-600" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="unitOfMeasurement">Unit of Measurement</Label>
                      <Field id="unitOfMeasurement" name="unitOfMeasurement" as={Input} placeholder="e.g. pcs, kg, m" />
                      <ErrorMessage name="unitOfMeasurement" component="p" className="text-sm text-red-600" />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="quantity">Quantity</Label>
                      <Field id="quantity" name="quantity" as={Input} type="number" min="0" placeholder="0" />
                      <ErrorMessage name="quantity" component="p" className="text-sm text-red-600" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="itemGroup">Item Group</Label>
                    <Field
                      id="itemGroup"
                      name="itemGroup"
                      as="select"
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option value="" disabled>
                        {loadingGroups ? "Loading..." : "Select item group"}
                      </option>
                      {itemGroups.map((g) => (
                        <option key={g.item_group_id} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </Field>
                    {groupsError && (
                      <p className="text-sm text-red-600">{groupsError}</p>
                    )}
                    <ErrorMessage name="itemGroup" component="p" className="text-sm text-red-600" />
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
                      {loadingProjects ? "Loading..." : "Select project (optional)"}
                    </option>
                    {projects
                      .map((p) => (
                        <option key={p.project_code} value={p.project_code}>
                          {p.project_name}
                        </option>
                      ))}
                  </Field>
                  {projectsError && (
                    <p className="text-sm text-red-600">{projectsError}</p>
                  )}
                </div>

                  <div className="space-y-2">
                    <Label htmlFor="itemLocation">Item Location (Optional)</Label>
                    <Field id="itemLocation" name="itemLocation" as={Input} placeholder="e.g. A1-B2-C3, Warehouse Zone 1" />
                    <ErrorMessage name="itemLocation" component="p" className="text-sm text-red-600" />
                  </div>

                  <div className="flex items-center gap-2">
                    <Field id="hasSerials" name="hasSerials" type="checkbox" />
                    <Label htmlFor="hasSerials">Has serial numbers</Label>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? "Saving..." : "Save"}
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


