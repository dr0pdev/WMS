"use client";

import { useEffect, useState } from "react";
import { Formik, Form, Field, ErrorMessage } from "formik";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { logObjectChanges, logFieldChange } from "@/lib/utils/auditLogger";
import { Pencil, Trash2, Plus } from "lucide-react";

type EditIssueModalProps = {
  open: boolean;
  onClose: () => void;
  issueId: number | null;
  onIssueUpdated?: () => void;
};

type Header = {
  issue_id: number;
  issue_date: string;
  project_code: string | null;
  ogp_number: string | null;
  dc_number: string | null;
  so_number: string | null;
  notes: string | null;
};

type Line = {
  issue_line_id: number;
  item_id: number | null;
  part_number: string | null;
  quantity: number | null;
  description: string | null;
};

export function EditIssueModal({ open, onClose, issueId, onIssueUpdated }: EditIssueModalProps) {
  const [originalHeader, setOriginalHeader] = useState<Header | null>(null);
  const [originalLines, setOriginalLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<Array<{ project_code: string; project_name: string }>>([]);
  const [items, setItems] = useState<Array<{ id: number; part_number: string; description: string }>>([]);

  useEffect(() => {
    if (!open || !issueId) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();
        
        // Fetch issue data
        const [{ data: hdr, error: hdrErr }, { data: ln, error: lnErr }] = await Promise.all([
          supabase
            .from("issues_headers")
            .select(`issue_id, issue_date, project_code, ogp_number, dc_number, so_number, notes`)
            .eq("issue_id", issueId)
            .limit(1)
            .maybeSingle(),
          supabase
            .from("issues_lines")
            .select(`issue_line_id, item_id, quantity, items!item_id ( part_number, description )`)
            .eq("issue_id", issueId)
            .order("issue_line_id", { ascending: true }),
        ]);
        
        if (hdrErr) throw hdrErr;
        if (lnErr) throw lnErr;
        
        if (!cancelled) {
          const h = hdr as {
            issue_id: number;
            issue_date: string;
            project_code: string | null;
            ogp_number: string | null;
            dc_number: string | null;
            so_number: string | null;
            notes: string | null;
          } | null;
          
          setOriginalHeader(h ? {
            issue_id: h.issue_id,
            issue_date: h.issue_date,
            project_code: h.project_code ?? null,
            ogp_number: h.ogp_number ?? null,
            dc_number: h.dc_number ?? null,
            so_number: h.so_number ?? null,
            notes: h.notes ?? null,
          } : null);
          
          const rows = (ln as unknown as Array<{
            issue_line_id: number;
            item_id: number | null;
            quantity: number | null;
            items?: { part_number: string; description: string };
          }> | null) ?? [];
          
          setOriginalLines(rows.map(r => ({
            issue_line_id: r.issue_line_id,
            item_id: r.item_id ?? null,
            part_number: r.items?.part_number ?? null,
            quantity: r.quantity ?? null,
            description: r.items?.description ?? null,
          })));
        }
        
        // Fetch dropdown data
        const [projRes, itemsRes] = await Promise.all([
          supabase.from("projects").select("project_code, project_name").eq("project_status", "ACTIVE").order("project_name"),
          supabase.from("items").select("id, part_number, description").order("part_number").limit(1000),
        ]);
        
        if (!cancelled) {
          setProjects((projRes.data || []) as Array<{ project_code: string; project_name: string }>);
          setItems((itemsRes.data || []) as Array<{ id: number; part_number: string; description: string }>);
        }
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load issue");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, issueId]);

  if (!open || !issueId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-hidden">
        <Card className="flex flex-col max-h-[90vh]">
          <CardHeader className="flex-row items-center justify-between flex-shrink-0">
            <CardTitle>Edit Issue #{issueId}</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          </CardHeader>
          <CardContent className="overflow-y-auto flex-1">
            {error && (
              <div className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>
            )}
            {loading ? (
              <div className="py-6 text-sm text-muted-foreground">Loading issue...</div>
            ) : originalHeader ? (
              <Formik
                enableReinitialize
                initialValues={{
                  issue_date: originalHeader.issue_date ? new Date(originalHeader.issue_date).toISOString().split('T')[0] : "",
                  project_code: originalHeader.project_code || "",
                  ogp_number: originalHeader.ogp_number || "",
                  dc_number: originalHeader.dc_number || "",
                  so_number: originalHeader.so_number || "",
                  notes: originalHeader.notes || "",
                  lines: originalLines.map(l => ({
                    issue_line_id: l.issue_line_id,
                    item_id: l.item_id?.toString() || "",
                    quantity: l.quantity?.toString() || "",
                  })),
                }}
                onSubmit={async (values, { setSubmitting }) => {
                  try {
                    setSaving(true);
                    setError(null);
                    const supabase = await createClient();
                    
                    // Prepare header update
                    const headerUpdate: Record<string, unknown> = {
                      issue_date: values.issue_date || new Date().toISOString().split('T')[0],
                      project_code: values.project_code ? Number(values.project_code) : null,
                      ogp_number: values.ogp_number || null,
                      dc_number: values.dc_number || null,
                      so_number: values.so_number || null,
                      notes: values.notes || null,
                    };
                    
                    // Log header changes
                    const originalHeaderObj: Record<string, unknown> = {
                      issue_date: originalHeader.issue_date,
                      project_code: originalHeader.project_code,
                      ogp_number: originalHeader.ogp_number,
                      dc_number: originalHeader.dc_number,
                      so_number: originalHeader.so_number,
                      notes: originalHeader.notes,
                    };
                    
                    await logObjectChanges('ISSUE', issueId, 'HEADER', originalHeaderObj, headerUpdate);
                    
                    // Update header
                    const { error: headerError } = await supabase
                      .from("issues_headers")
                      .update(headerUpdate)
                      .eq("issue_id", issueId);
                    
                    if (headerError) throw headerError;
                    
                    // Handle line changes
                    const existingLineIds = new Set(originalLines.map(l => l.issue_line_id));
                    const submittedLineIds = new Set(values.lines.map(l => l.issue_line_id).filter(id => id > 0));
                    
                    // Delete removed lines and adjust item quantities
                    for (const line of originalLines) {
                      if (!submittedLineIds.has(line.issue_line_id)) {
                        await logFieldChange({
                          document_type: 'ISSUE',
                          document_id: issueId,
                          change_type: 'LINE_DELETE',
                          line_id: line.issue_line_id,
                          field_name: 'line',
                          old_value: JSON.stringify({ item_id: line.item_id, quantity: line.quantity }),
                          new_value: null,
                        });
                        
                        // Increment item quantity (reverse issue effect)
                        if (line.item_id && line.quantity) {
                          const { data: item, error: itemError } = await supabase
                            .from("items")
                            .select("quantity")
                            .eq("id", line.item_id)
                            .single();
                          
                          if (itemError) throw itemError;
                          
                          const newQty = (item.quantity ?? 0) + (line.quantity ?? 0);
                          const { error: qtyError } = await supabase
                            .from("items")
                            .update({ quantity: newQty })
                            .eq("id", line.item_id);
                          
                          if (qtyError) throw qtyError;
                        }
                        
                        const { error: deleteError } = await supabase
                          .from("issues_lines")
                          .delete()
                          .eq("issue_line_id", line.issue_line_id);
                        
                        if (deleteError) throw deleteError;
                      }
                    }
                    
                    // Update or insert lines
                    for (const line of values.lines) {
                      const lineId = line.issue_line_id;
                      const itemId = line.item_id ? Number(line.item_id) : null;
                      const quantity = line.quantity ? Number(line.quantity) : null;
                      
                      if (!itemId || !quantity || quantity <= 0) continue;
                      
                      if (lineId > 0 && existingLineIds.has(lineId)) {
                        // Update existing line
                        const originalLine = originalLines.find(l => l.issue_line_id === lineId);
                        if (originalLine) {
                          await logObjectChanges(
                            'ISSUE',
                            issueId,
                            'LINE_UPDATE',
                            { item_id: originalLine.item_id, quantity: originalLine.quantity },
                            { item_id: itemId, quantity: quantity },
                            lineId
                          );
                          
                          // Adjust item quantities
                          // If item_id changed, reverse old item and deduct from new item
                          if (originalLine.item_id !== itemId) {
                            // Increment old item (reverse issue)
                            if (originalLine.item_id && originalLine.quantity) {
                              const { data: oldItem, error: oldItemError } = await supabase
                                .from("items")
                                .select("quantity")
                                .eq("id", originalLine.item_id)
                                .single();
                              
                              if (oldItemError) throw oldItemError;
                              
                              const oldNewQty = (oldItem.quantity ?? 0) + (originalLine.quantity ?? 0);
                              const { error: oldQtyError } = await supabase
                                .from("items")
                                .update({ quantity: oldNewQty })
                                .eq("id", originalLine.item_id);
                              
                              if (oldQtyError) throw oldQtyError;
                            }
                            
                            // Decrement new item
                            const { data: newItem, error: newItemError } = await supabase
                              .from("items")
                              .select("quantity")
                              .eq("id", itemId)
                              .single();
                            
                            if (newItemError) throw newItemError;
                            
                            const newNewQty = Math.max(0, (newItem.quantity ?? 0) - quantity);
                            const { error: newQtyError } = await supabase
                              .from("items")
                              .update({ quantity: newNewQty })
                              .eq("id", itemId);
                            
                            if (newQtyError) throw newQtyError;
                          } else if (originalLine.quantity !== quantity) {
                            // Same item, different quantity - adjust the difference
                            const qtyDiff = (originalLine.quantity ?? 0) - quantity; // Positive diff means we need to add back
                            const { data: item, error: itemError } = await supabase
                              .from("items")
                              .select("quantity")
                              .eq("id", itemId)
                              .single();
                            
                            if (itemError) throw itemError;
                            
                            const newQty = Math.max(0, (item.quantity ?? 0) + qtyDiff);
                            const { error: qtyError } = await supabase
                              .from("items")
                              .update({ quantity: newQty })
                              .eq("id", itemId);
                            
                            if (qtyError) throw qtyError;
                          }
                        }
                        
                        const { error: updateError } = await supabase
                          .from("issues_lines")
                          .update({ item_id: itemId, quantity })
                          .eq("issue_line_id", lineId);
                        
                        if (updateError) throw updateError;
                      } else {
                        // Insert new line and decrement item quantity
                        const { data: newLine, error: insertError } = await supabase
                          .from("issues_lines")
                          .insert({
                            issue_id: issueId,
                            item_id: itemId,
                            quantity,
                          })
                          .select("issue_line_id")
                          .single();
                        
                        if (insertError) throw insertError;
                        
                        // Decrement item quantity
                        const { data: item, error: itemError } = await supabase
                          .from("items")
                          .select("quantity")
                          .eq("id", itemId)
                          .single();
                        
                        if (itemError) throw itemError;
                        
                        const newQty = Math.max(0, (item.quantity ?? 0) - quantity);
                        const { error: qtyError } = await supabase
                          .from("items")
                          .update({ quantity: newQty })
                          .eq("id", itemId);
                        
                        if (qtyError) throw qtyError;
                        
                        await logFieldChange({
                          document_type: 'ISSUE',
                          document_id: issueId,
                          change_type: 'LINE_ADD',
                          line_id: newLine.issue_line_id,
                          field_name: 'line',
                          old_value: null,
                          new_value: JSON.stringify({ item_id: itemId, quantity }),
                        });
                      }
                    }
                    
                    toast.success("Issue updated successfully");
                    onIssueUpdated?.();
                    onClose();
                  } catch (e: unknown) {
                    setError(e instanceof Error ? e.message : "Failed to update issue");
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
                        <Label htmlFor="issue_date">Issue Date</Label>
                        <Field id="issue_date" name="issue_date" type="date" as={Input} />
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
                        <Label htmlFor="ogp_number">OGP Number</Label>
                        <Field id="ogp_number" name="ogp_number" as={Input} />
                      </div>
                      <div>
                        <Label htmlFor="dc_number">DC Number</Label>
                        <Field id="dc_number" name="dc_number" as={Input} />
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
                            setFieldValue("lines", [...values.lines, { issue_line_id: 0, item_id: "", quantity: "" }]);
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
              <div className="py-6 text-sm text-muted-foreground">Issue not found.</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

