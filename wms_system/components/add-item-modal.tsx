"use client";

import { useEffect, useState } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

type AddItemModalProps = {
  open: boolean;
  onClose: () => void;
  onItemAdded?: () => void;
};

async function fetchItemGroups() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("item_groups")
    .select("item_group_id, name")
    .order("name", { ascending: true });
  if (error) {
    console.error("Error fetching item groups:", error);
    return [];
  }
  return data;
}

export function AddItemModal({ open, onClose, onItemAdded }: AddItemModalProps) {
  const [itemGroups, setItemGroups] = useState<{ item_group_id: number; name: string }[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [groupsLoaded, setGroupsLoaded] = useState(false);

  useEffect(() => {
    if (!open || groupsLoaded) return;
    let isCancelled = false;
    const load = async () => {
      setLoadingGroups(true);
      setGroupsError(null);
      const groups = await fetchItemGroups();
      if (!isCancelled) {
        setItemGroups(Array.isArray(groups) ? groups : []);
        setLoadingGroups(false);
        setGroupsLoaded(true);
      }
    };
    load();
    return () => {
      isCancelled = true;
    };
  }, [open, groupsLoaded]);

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
              initialValues={{
                partNumber: "",
                description: "",
                unitOfMeasurement: "",
                itemGroup: "",
                quantity: "",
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
                      part_number: values.partNumber,
                      description: values.description,
                      uom: values.unitOfMeasurement,
                      item_group_id: selectedGroup.item_group_id,
                      quantity: Number(values.quantity)
                    })
                    .select();

                  if (error) {
                    console.error("Error inserting item:", error);
                    if (error.code === '23505') { // Unique constraint violation
                      setFieldError("partNumber", "Part number already exists");
                    } else {
                      setFieldError("general", error.message || "Failed to save item");
                    }
                    return;
                  }

                  console.log("Item saved successfully:", data);
                  resetForm();
                  onClose();
                  onItemAdded?.();
                } catch (error: any) {
                  console.error("Unexpected error:", error);
                  setFieldError("general", "An unexpected error occurred");
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {({ isSubmitting, errors }) => (
                <Form className="space-y-6">
                  {errors.general && (
                    <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md">
                      {errors.general}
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
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="quantity">Quantity</Label>
                    <Field id="quantity" name="quantity" as={Input} type="number" min="0" placeholder="0" />
                    <ErrorMessage name="quantity" component="p" className="text-sm text-red-600" />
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


