"use client";

import { useEffect, useState } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

async function fetchItemGroups() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("item_groups")
    .select("name")
    .order("name", { ascending: true });
  if (error) {
    console.error("Error fetching item groups:", error);
    return [];
  }
  return data;
}

export default function ItemsPage() {
  const [showAddModal, setShowAddModal] = useState(false);
  const [itemGroups, setItemGroups] = useState<{ name: string }[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [groupsLoaded, setGroupsLoaded] = useState(false);

  useEffect(() => {
    if (!showAddModal || groupsLoaded) return;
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
  }, [showAddModal, groupsLoaded]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Items</h1>
          <p className="text-muted-foreground">
            Manage your inventory items and stock levels
          </p>
        </div>
        <Button onClick={() => setShowAddModal(true)}>Add Item</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Item Management</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Item management interface will be implemented here.
          </p>
        </CardContent>
      </Card>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowAddModal(false)} />
          <div className="relative z-10 w-full max-w-lg">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>Add Item</CardTitle>
                <Button variant="outline" size="sm" onClick={() => setShowAddModal(false)}>Close</Button>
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
                  onSubmit={async (values, { setSubmitting, resetForm }) => {
                    try {
                      // TODO: replace with API/Supabase insert
                      console.log("Add Item submit", values);
                      resetForm();
                      setShowAddModal(false);
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                >
                  {({ isSubmitting }) => (
                    <Form className="space-y-6">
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
                              <option key={g.name} value={g.name}>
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
                        <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>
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
      )}
    </div>
  );
}

