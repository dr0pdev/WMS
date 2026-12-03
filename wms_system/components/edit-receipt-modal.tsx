"use client";

import { useEffect, useState } from "react";
import { Formik, Form, Field } from "formik";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { logObjectChanges, logFieldChange } from "@/lib/utils/auditLogger";
import { Trash2, Plus } from "lucide-react";

type EditReceiptModalProps = {
  open: boolean;
  onClose: () => void;
  receiptId: number | null;
  onReceiptUpdated?: () => void;
};

type Header = {
  receipt_id: number;
  created_at: string;
  po_number: string | null;
  po_type: string | null;
  project_code: string | null;
  vendor_id: number | null;
  igp_number: string | null;
  so_number: string | null;
  notes: string | null;
  vendor_name: string | null;
};

type Line = {
  receipt_line_id: number;
  item_id: number | null;
  part_number: string | null;
  quantity: number | null;
  description: string | null;
};

export function EditReceiptModal({ open, onClose, receiptId, onReceiptUpdated }: EditReceiptModalProps) {
  const [originalHeader, setOriginalHeader] = useState<Header | null>(null);
  const [originalLines, setOriginalLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<Array<{ project_code: string; project_name: string }>>([]);
  const [vendors, setVendors] = useState<Array<{ vendor_id: number; vendor_name: string }>>([]);
  const [items, setItems] = useState<Array<{ id: number; part_number: string; description: string }>>([]);

  useEffect(() => {
    if (!open || !receiptId) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();
        
        // Fetch receipt data
        const [{ data: hdr, error: hdrErr }, { data: ln, error: lnErr }] = await Promise.all([
          supabase
            .from("receipt_headers")
            .select(`receipt_id, created_at, po_number, po_type, project_code, vendor_id, igp_number, so_number, notes, vendors:vendors ( vendor_name )`)
            .eq("receipt_id", receiptId)
            .limit(1)
            .maybeSingle(),
          supabase
            .from("receipt_lines")
            .select(`receipt_line_id, item_id, quantity, items!item_id ( part_number, description )`)
            .eq("receipt_id", receiptId)
            .order("receipt_line_id", { ascending: true }),
        ]);
        
        if (hdrErr) throw hdrErr;
        if (lnErr) throw lnErr;
        
        if (!cancelled) {
          const h = hdr as {
            receipt_id: number;
            created_at: string;
            po_number: string | null;
            po_type: string | null;
            project_code: string | null;
            vendor_id: number | null;
            igp_number: string | null;
            so_number: string | null;
            notes: string | null;
            vendors?: { vendor_name: string };
          } | null;
          
          setOriginalHeader(h ? {
            receipt_id: h.receipt_id,
            created_at: h.created_at,
            po_number: h.po_number ?? null,
            po_type: h.po_type ?? null,
            project_code: h.project_code ?? null,
            vendor_id: h.vendor_id ?? null,
            igp_number: h.igp_number ?? null,
            so_number: h.so_number ?? null,
            notes: h.notes ?? null,
            vendor_name: h?.vendors?.vendor_name ?? null,
          } : null);
          
          const rows = (ln as unknown as Array<{
            receipt_line_id: number;
            item_id: number | null;
            quantity: number | null;
            items?: { part_number: string; description: string };
          }> | null) ?? [];
          
          setOriginalLines(rows.map(r => ({
            receipt_line_id: r.receipt_line_id,
            item_id: r.item_id ?? null,
            part_number: r.items?.part_number ?? null,
            quantity: r.quantity ?? null,
            description: r.items?.description ?? null,
          })));
        }
        
        // Fetch dropdown data
        const [projRes, vendRes, itemsRes] = await Promise.all([
          supabase.from("projects").select("project_code, project_name").eq("project_status", "ACTIVE").order("project_name"),
          supabase.from("vendors").select("vendor_id, vendor_name").order("vendor_name"),
          supabase.from("items").select("id, part_number, description").order("part_number").limit(1000),
        ]);
        
        if (!cancelled) {
          setProjects((projRes.data || []) as Array<{ project_code: string; project_name: string }>);
          setVendors((vendRes.data || []) as Array<{ vendor_id: number; vendor_name: string }>);
          setItems((itemsRes.data || []) as Array<{ id: number; part_number: string; description: string }>);
        }
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load receipt");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, receiptId]);

  if (!open || !receiptId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-hidden">
        <Card className="flex flex-col max-h-[90vh]">
          <CardHeader className="flex-row items-center justify-between flex-shrink-0">
            <CardTitle>Edit Receipt #{receiptId}</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent className="overflow-y-auto flex-1">
            {error && (
              <div className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>
            )}
            {loading ? (
              <div className="py-6 text-sm text-muted-foreground">Loading receipt...</div>
            ) : originalHeader ? (
              <Formik
                enableReinitialize
                initialValues={{
                  po_number: originalHeader.po_number || "",
                  po_type: originalHeader.po_type || "",
                  project_code: originalHeader.project_code || "",
                  vendor_id: originalHeader.vendor_id?.toString() || "",
                  igp_number: originalHeader.igp_number || "",
                  so_number: originalHeader.so_number || "",
                  notes: originalHeader.notes || "",
                  auditNotes: "",
                  lines: originalLines.map(l => ({
                    receipt_line_id: l.receipt_line_id,
                    item_id: l.item_id?.toString() || "",
                    quantity: l.quantity?.toString() || "",
                  })),
                }}
                onSubmit={async (values, { setSubmitting }) => {
                  try {
                    setSaving(true);
                    setError(null);
                    const supabase = await createClient();
                    
                    // Re-check if receipt has been reversed since modal was opened
                    const { data: currentReceipt, error: checkError } = await supabase
                      .from("receipt_headers")
                      .select("reversed")
                      .eq("receipt_id", receiptId)
                      .single();
                    
                    if (checkError) throw checkError;
                    if (currentReceipt.reversed) {
                      throw new Error("This receipt has been reversed and can no longer be edited.");
                    }
                    
                    // Prepare header update
                    const headerUpdate: Record<string, unknown> = {
                      po_number: values.po_number || null,
                      po_type: values.po_type || null,
                      project_code: values.project_code ? Number(values.project_code) : null,
                      vendor_id: values.vendor_id ? Number(values.vendor_id) : null,
                      igp_number: values.igp_number || null,
                      so_number: values.so_number || null,
                      notes: values.notes || null,
                    };
                    
                    // Log header changes
                    const originalHeaderObj: Record<string, unknown> = {
                      po_number: originalHeader.po_number,
                      po_type: originalHeader.po_type,
                      project_code: originalHeader.project_code,
                      vendor_id: originalHeader.vendor_id,
                      igp_number: originalHeader.igp_number,
                      so_number: originalHeader.so_number,
                      notes: originalHeader.notes,
                    };
                    
                    const editReason = values.auditNotes.trim() || undefined;
                    
                    await logObjectChanges('RECEIPT', receiptId, 'HEADER', originalHeaderObj, headerUpdate, undefined, editReason);
                    
                    // Update header
                    const { error: headerError } = await supabase
                      .from("receipt_headers")
                      .update(headerUpdate)
                      .eq("receipt_id", receiptId);
                    
                    if (headerError) throw headerError;
                    
                    // Handle line changes
                    const existingLineIds = new Set(originalLines.map(l => l.receipt_line_id));
                    const submittedLineIds = new Set(values.lines.map(l => l.receipt_line_id).filter(id => id > 0));
                    
                    // Delete removed lines and adjust item quantities
                    for (const line of originalLines) {
                      if (!submittedLineIds.has(line.receipt_line_id)) {
                        await logFieldChange({
                          document_type: 'RECEIPT',
                          document_id: receiptId,
                          change_type: 'LINE_DELETE',
                          line_id: line.receipt_line_id,
                          field_name: 'line',
                          old_value: JSON.stringify({ item_id: line.item_id, quantity: line.quantity }),
                          new_value: null,
                          notes: editReason ?? null,
                        });
                        
                        // Decrement item quantity (reverse receipt effect)
                        if (line.item_id && line.quantity) {
                          const { data: item, error: itemError } = await supabase
                            .from("items")
                            .select("quantity")
                            .eq("id", line.item_id)
                            .single();
                          
                          if (itemError) throw itemError;
                          
                          const currentQty = item.quantity ?? 0;
                          const lineQty = line.quantity ?? 0;
                          if (currentQty < lineQty) {
                            throw new Error(`Cannot remove receipt line for ${line.part_number || 'item'}: insufficient stock (have ${currentQty}, need to return ${lineQty}). Items may have been issued.`);
                          }
                          const newQty = currentQty - lineQty;
                          const { error: qtyError } = await supabase
                            .from("items")
                            .update({ quantity: newQty })
                            .eq("id", line.item_id);
                          
                          if (qtyError) throw qtyError;
                        }
                        
                        const { error: deleteError } = await supabase
                          .from("receipt_lines")
                          .delete()
                          .eq("receipt_line_id", line.receipt_line_id);
                        
                        if (deleteError) throw deleteError;
                      }
                    }
                    
                    // Update or insert lines
                    for (const line of values.lines) {
                      const lineId = line.receipt_line_id;
                      const itemId = line.item_id ? Number(line.item_id) : null;
                      const quantity = line.quantity ? Number(line.quantity) : null;
                      
                      if (!itemId || !quantity || quantity <= 0) continue;
                      
                      if (lineId > 0 && existingLineIds.has(lineId)) {
                        // Update existing line
                        const originalLine = originalLines.find(l => l.receipt_line_id === lineId);
                        if (originalLine) {
                          await logObjectChanges(
                            'RECEIPT',
                            receiptId,
                            'LINE_UPDATE',
                            { item_id: originalLine.item_id, quantity: originalLine.quantity },
                            { item_id: itemId, quantity: quantity },
                            lineId,
                            editReason
                          );
                          
                          // Adjust item quantities
                          // If item_id changed, reverse old item (decrement) and add to new item (increment)
                          if (originalLine.item_id !== itemId) {
                            // Reverse old item (decrement - reverse the receipt effect)
                            if (originalLine.item_id && originalLine.quantity) {
                              const { data: oldItem, error: oldItemError } = await supabase
                                .from("items")
                                .select("quantity")
                                .eq("id", originalLine.item_id)
                                .single();
                              
                              if (oldItemError) throw oldItemError;
                              
                              const oldCurrentQty = oldItem.quantity ?? 0;
                              const oldLineQty = originalLine.quantity ?? 0;
                              if (oldCurrentQty < oldLineQty) {
                                throw new Error(`Cannot change item on receipt line: insufficient stock for ${originalLine.part_number || 'original item'} (have ${oldCurrentQty}, need ${oldLineQty}).`);
                              }
                              const oldNewQty = oldCurrentQty - oldLineQty;
                              const { error: oldQtyError } = await supabase
                                .from("items")
                                .update({ quantity: oldNewQty })
                                .eq("id", originalLine.item_id);
                              
                              if (oldQtyError) throw oldQtyError;
                            }
                            
                            // Increment new item
                            const { data: newItem, error: newItemError } = await supabase
                              .from("items")
                              .select("quantity")
                              .eq("id", itemId)
                              .single();
                            
                            if (newItemError) throw newItemError;
                            
                            const newNewQty = (newItem.quantity ?? 0) + quantity;
                            const { error: newQtyError } = await supabase
                              .from("items")
                              .update({ quantity: newNewQty })
                              .eq("id", itemId);
                            
                            if (newQtyError) throw newQtyError;
                          } else if (originalLine.quantity !== quantity) {
                            // Same item, different quantity - adjust the difference
                            const qtyDiff = quantity - (originalLine.quantity ?? 0);
                            const { data: item, error: itemError } = await supabase
                              .from("items")
                              .select("quantity")
                              .eq("id", itemId)
                              .single();
                            
                            if (itemError) throw itemError;
                            
                            const currentQty = item.quantity ?? 0;
                            if (currentQty + qtyDiff < 0) {
                              throw new Error(`Cannot reduce receipt quantity for ${originalLine.part_number || 'item'}: insufficient stock (have ${currentQty}, reducing by ${Math.abs(qtyDiff)}).`);
                            }
                            const newQty = currentQty + qtyDiff;
                            const { error: qtyError } = await supabase
                              .from("items")
                              .update({ quantity: newQty })
                              .eq("id", itemId);
                            
                            if (qtyError) throw qtyError;
                          }
                        }
                        
                        const { error: updateError } = await supabase
                          .from("receipt_lines")
                          .update({ item_id: itemId, quantity })
                          .eq("receipt_line_id", lineId);
                        
                        if (updateError) throw updateError;
                      } else {
                        // Insert new line and increment item quantity
                        const { data: newLine, error: insertError } = await supabase
                          .from("receipt_lines")
                          .insert({
                            receipt_id: receiptId,
                            item_id: itemId,
                            quantity,
                          })
                          .select("receipt_line_id")
                          .single();
                        
                        if (insertError) throw insertError;
                        
                        // Increment item quantity
                        const { data: item, error: itemError } = await supabase
                          .from("items")
                          .select("quantity")
                          .eq("id", itemId)
                          .single();
                        
                        if (itemError) throw itemError;
                        
                        const newQty = (item.quantity ?? 0) + quantity;
                        const { error: qtyError } = await supabase
                          .from("items")
                          .update({ quantity: newQty })
                          .eq("id", itemId);
                        
                        if (qtyError) throw qtyError;
                        
                        await logFieldChange({
                          document_type: 'RECEIPT',
                          document_id: receiptId,
                          change_type: 'LINE_ADD',
                          line_id: newLine.receipt_line_id,
                          field_name: 'line',
                          old_value: null,
                          new_value: JSON.stringify({ item_id: itemId, quantity }),
                          notes: editReason ?? null,
                        });
                      }
                    }
                    
                    toast.success("Receipt updated successfully");
                    onReceiptUpdated?.();
                    onClose();
                  } catch (e: unknown) {
                    setError(e instanceof Error ? e.message : "Failed to update receipt");
                  } finally {
                    setSaving(false);
                    setSubmitting(false);
                  }
                }}
              >
                {({ values, setFieldValue }) => (
                  <Form className="space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="po_number">PO Number</Label>
                        <Field id="po_number" name="po_number" as={Input} />
                      </div>
                      <div>
                        <Label htmlFor="po_type">PO Type</Label>
                        <Field id="po_type" name="po_type" as={Input} />
                      </div>
                      <div>
                        <Label htmlFor="project_code">Project</Label>
                        <Field
                          id="project_code"
                          name="project_code"
                          as="select"
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        >
                          <option value="">Select project</option>
                          {projects.map(p => (
                            <option key={p.project_code} value={p.project_code}>{p.project_name}</option>
                          ))}
                        </Field>
                      </div>
                      <div>
                        <Label htmlFor="vendor_id">Vendor</Label>
                        <Field
                          id="vendor_id"
                          name="vendor_id"
                          as="select"
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        >
                          <option value="">Select vendor</option>
                          {vendors.map(v => (
                            <option key={v.vendor_id} value={v.vendor_id}>{v.vendor_name}</option>
                          ))}
                        </Field>
                      </div>
                      <div>
                        <Label htmlFor="igp_number">IGP Number</Label>
                        <Field id="igp_number" name="igp_number" as={Input} />
                      </div>
                      <div>
                        <Label htmlFor="so_number">SO Number</Label>
                        <Field id="so_number" name="so_number" as={Input} />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="notes">Notes</Label>
                      <Field
                        id="notes"
                        name="notes"
                        as="textarea"
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
                      />
                    </div>
                    
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <Label>Items</Label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setFieldValue("lines", [...values.lines, { receipt_line_id: 0, item_id: "", quantity: "" }]);
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Add Line
                        </Button>
                      </div>
                      <div className="rounded-md border max-h-[300px] overflow-y-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Item</TableHead>
                              <TableHead className="text-right">Quantity</TableHead>
                              <TableHead className="w-12"></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {values.lines.map((line, idx) => (
                              <TableRow key={idx}>
                                <TableCell>
                                  <Field
                                    name={`lines.${idx}.item_id`}
                                    as="select"
                                    className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
                                  >
                                    <option value="">Select item</option>
                                    {items.map(item => (
                                      <option key={item.id} value={item.id}>
                                        {item.part_number} - {item.description}
                                      </option>
                                    ))}
                                  </Field>
                                </TableCell>
                                <TableCell>
                                  <Field
                                    name={`lines.${idx}.quantity`}
                                    type="number"
                                    min="1"
                                    as={Input}
                                    className="text-right"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      const newLines = values.lines.filter((_, i) => i !== idx);
                                      setFieldValue("lines", newLines);
                                    }}
                                  >
                                    <Trash2 className="h-4 w-4 text-red-600" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="auditNotes">Reason / Notes for Edit (Optional)</Label>
                      <Field
                        id="auditNotes"
                        name="auditNotes"
                        as="textarea"
                        rows={2}
                        placeholder="Explain why this receipt is being edited (recorded in Audit Logs)..."
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[60px]"
                      />
                    </div>
                    
                    <div className="flex items-center gap-3">
                      <Button type="submit" disabled={saving}>
                        {saving ? "Saving..." : "Save Changes"}
                      </Button>
                      <Button type="button" variant="outline" onClick={onClose}>
                        Cancel
                      </Button>
                    </div>
                  </Form>
                )}
              </Formik>
            ) : (
              <div className="py-6 text-sm text-muted-foreground">Receipt not found.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

