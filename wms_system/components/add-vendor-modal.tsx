"use client";

import { useState } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

type AddVendorModalProps = {
  open: boolean;
  onClose: () => void;
  onVendorAdded?: () => void;
};

export function AddVendorModal({ open, onClose, onVendorAdded }: AddVendorModalProps) {
  const [generalError, setGeneralError] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Add Vendor</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent>
            <Formik
              initialValues={{
                vendorId: "",
                vendorName: "",
              }}
              validate={(values) => {
                const errors: Record<string, string> = {};
                if (!values.vendorId) errors.vendorId = "Required";
                if (!values.vendorName) errors.vendorName = "Required";
                
                // Validate vendor ID is a number
                if (values.vendorId && (isNaN(Number(values.vendorId)) || Number(values.vendorId) <= 0)) {
                  errors.vendorId = "Must be a positive number";
                }
                
                return errors;
              }}
              onSubmit={async (values, { setSubmitting, resetForm, setFieldError }) => {
                try {
                  setGeneralError(null);
                  const supabase = await createClient();
                  
                  // Check if vendor ID already exists
                  const { data: existingVendor, error: checkError } = await supabase
                    .from("Vendors")
                    .select("vendor_id")
                    .eq("vendor_id", Number(values.vendorId))
                    .maybeSingle();

                  if (checkError) {
                    setGeneralError("Failed to check existing vendors");
                    return;
                  }

                  if (existingVendor) {
                    setFieldError("vendorId", "Vendor ID already exists");
                    return;
                  }

                  // Insert the new vendor
                  const { data, error } = await supabase
                    .from("Vendors")
                    .insert({
                      vendor_id: Number(values.vendorId),
                      vendor_name: values.vendorName.trim()
                    })
                    .select();

                  if (error) {
                    console.error("Error inserting vendor:", error);
                    if (error.code === '23505') { // Unique constraint violation
                      setFieldError("vendorId", "Vendor ID already exists");
                    } else {
                      setGeneralError(error.message || "Failed to save vendor");
                    }
                    return;
                  }

                  console.log("Vendor saved successfully:", data);
                  toast.success("Vendor added successfully");
                  resetForm();
                  onClose();
                  onVendorAdded?.();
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
                    <Label htmlFor="vendorId">Vendor ID</Label>
                    <Field 
                      id="vendorId" 
                      name="vendorId" 
                      as={Input} 
                      type="number"
                      min="1"
                      placeholder="e.g. 1001" 
                    />
                    <ErrorMessage name="vendorId" component="p" className="text-sm text-red-600" />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="vendorName">Vendor Name</Label>
                    <Field 
                      id="vendorName" 
                      name="vendorName" 
                      as={Input} 
                      placeholder="Enter vendor name" 
                    />
                    <ErrorMessage name="vendorName" component="p" className="text-sm text-red-600" />
                  </div>

                  <div className="flex items-center gap-3">
                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? "Saving..." : "Save Vendor"}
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
