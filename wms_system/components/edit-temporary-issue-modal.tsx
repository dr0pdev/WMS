"use client";

import { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Trash2, Plus, X } from "lucide-react";

type EditTemporaryIssueModalProps = {
  open: boolean;
  onClose: () => void;
  tempIssueId: number | null;
  onIssueUpdated?: () => void;
};

type OriginalLine = {
  temp_issue_line_id: number;
  part_number: string;
  project_code: number;
  quantity: number;
  returned_quantity: number;
  description: string | null;
  uom: string | null;
  serials: string[];
};

type EditableLine = {
  temp_issue_line_id: number;
  part_number: string;
  quantity: string;
  returned_quantity: number;
  description: string | null;
  uom: string | null;
  availableQty: number;
  serials: string[];
};

type AvailableItem = {
  part_number: string;
  description: string | null;
  uom: string | null;
  quantity: number;
};

export function EditTemporaryIssueModal({
  open,
  onClose,
  tempIssueId,
  onIssueUpdated,
}: EditTemporaryIssueModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Header fields
  const [issuedTo, setIssuedTo] = useState("");
  const [expectedReturnDate, setExpectedReturnDate] = useState("");
  const [notes, setNotes] = useState("");
  const [projectCode, setProjectCode] = useState<number | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [issueTime, setIssueTime] = useState("");

  // Lines
  const [originalLines, setOriginalLines] = useState<OriginalLine[]>([]);
  const [editableLines, setEditableLines] = useState<EditableLine[]>([]);

  // Serial inputs per line index
  const [serialInputs, setSerialInputs] = useState<Record<number, string>>({});

  // Add item section
  const [availableItems, setAvailableItems] = useState<AvailableItem[]>([]);
  const [addSearch, setAddSearch] = useState("");
  const [showAddItems, setShowAddItems] = useState(false);

  useEffect(() => {
    if (!open || !tempIssueId) return;
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError(null);
        const supabase = await createClient();

        const { data: hdr, error: hdrErr } = await supabase
          .from("temp_issues_headers")
          .select("temp_issue_id, issue_time, issued_to, expected_return_date, status, notes")
          .eq("temp_issue_id", tempIssueId)
          .single();

        if (hdrErr) throw hdrErr;
        if (!hdr) throw new Error("Temporary issue not found");
        if (hdr.status === "RETURNED") {
          setError("Cannot edit a returned temporary issue");
          setLoading(false);
          return;
        }

        const { data: linesData, error: linesErr } = await supabase
          .from("temp_issues_lines")
          .select("temp_issue_line_id, part_number, project_code, quantity, returned_quantity")
          .eq("temp_issue_id", tempIssueId)
          .order("temp_issue_line_id", { ascending: true });

        if (linesErr) throw linesErr;

        const typedLines = (linesData || []) as Array<{
          temp_issue_line_id: number;
          part_number: string;
          project_code: number;
          quantity: number;
          returned_quantity: number;
        }>;

        const pCode = typedLines.length > 0 ? typedLines[0].project_code : null;

        let pName: string | null = null;
        if (pCode) {
          const { data: proj } = await supabase
            .from("projects")
            .select("project_name")
            .eq("project_code", pCode)
            .maybeSingle();
          pName = proj?.project_name || null;
        }

        const partNumbers = [...new Set(typedLines.map((l) => l.part_number))];
        const itemDetails: Record<string, { description: string | null; uom: string | null; quantity: number }> = {};

        if (partNumbers.length > 0 && pCode) {
          const { data: itemsData } = await supabase
            .from("items")
            .select("part_number, description, uom, quantity")
            .in("part_number", partNumbers)
            .eq("project_code", pCode);

          (itemsData || []).forEach((item: { part_number: string; description: string | null; uom: string | null; quantity: number | null }) => {
            itemDetails[item.part_number] = {
              description: item.description,
              uom: item.uom,
              quantity: item.quantity ?? 0,
            };
          });
        }

        // Fetch serials
        const lineIds = typedLines.map((l) => l.temp_issue_line_id);
        const serialsByLine: Record<number, string[]> = {};
        if (lineIds.length > 0) {
          const { data: serialsData } = await supabase
            .from("temp_issue_serials")
            .select("temp_issue_line_id, serial_number")
            .in("temp_issue_line_id", lineIds);

          (serialsData || []).forEach((s: { temp_issue_line_id: number; serial_number: string }) => {
            if (!serialsByLine[s.temp_issue_line_id]) serialsByLine[s.temp_issue_line_id] = [];
            serialsByLine[s.temp_issue_line_id].push(s.serial_number);
          });
        }

        if (cancelled) return;

        setIssueTime(hdr.issue_time);
        setIssuedTo(hdr.issued_to || "");
        setExpectedReturnDate(
          hdr.expected_return_date
            ? new Date(hdr.expected_return_date).toISOString().split("T")[0]
            : ""
        );
        setNotes(hdr.notes || "");
        setProjectCode(pCode);
        setProjectName(pName);

        const origLines: OriginalLine[] = typedLines.map((l) => ({
          temp_issue_line_id: l.temp_issue_line_id,
          part_number: l.part_number,
          project_code: l.project_code,
          quantity: l.quantity,
          returned_quantity: l.returned_quantity ?? 0,
          description: itemDetails[l.part_number]?.description || null,
          uom: itemDetails[l.part_number]?.uom || null,
          serials: serialsByLine[l.temp_issue_line_id] || [],
        }));

        setOriginalLines(origLines);
        setEditableLines(
          origLines.map((l) => ({
            temp_issue_line_id: l.temp_issue_line_id,
            part_number: l.part_number,
            quantity: String(l.quantity),
            returned_quantity: l.returned_quantity,
            description: l.description,
            uom: l.uom,
            availableQty: (itemDetails[l.part_number]?.quantity ?? 0) + l.quantity - l.returned_quantity,
            serials: [...l.serials],
          }))
        );
        setSerialInputs({});
        setShowAddItems(false);
        setAddSearch("");
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load temporary issue");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, tempIssueId]);

  // Load available items for adding new lines
  useEffect(() => {
    if (!showAddItems || !projectCode) return;
    let cancelled = false;

    (async () => {
      try {
        const supabase = await createClient();
        const { data, error: err } = await supabase
          .from("items")
          .select("part_number, description, uom, quantity")
          .eq("project_code", projectCode)
          .gt("quantity", 0)
          .order("part_number", { ascending: true });

        if (err) throw err;
        if (!cancelled) {
          setAvailableItems(
            (data || []).map((r: { part_number: string; description: string | null; uom: string | null; quantity: number | null }) => ({
              part_number: r.part_number,
              description: r.description,
              uom: r.uom,
              quantity: r.quantity ?? 0,
            }))
          );
        }
      } catch {
        // silently fail
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showAddItems, projectCode]);

  const filteredAvailableItems = useMemo(() => {
    const existingParts = new Set(editableLines.map((l) => l.part_number));
    const filtered = availableItems.filter((it) => !existingParts.has(it.part_number));
    const q = addSearch.trim().toLowerCase();
    if (!q) return filtered;
    return filtered.filter(
      (it) =>
        it.part_number.toLowerCase().includes(q) ||
        (it.description || "").toLowerCase().includes(q)
    );
  }, [availableItems, editableLines, addSearch]);

  const handleRemoveLine = (idx: number) => {
    setEditableLines((prev) => prev.filter((_, i) => i !== idx));
    setSerialInputs((prev) => {
      const next = { ...prev };
      delete next[idx];
      return next;
    });
  };

  const handleAddLine = (item: AvailableItem) => {
    setEditableLines((prev) => [
      ...prev,
      {
        temp_issue_line_id: 0,
        part_number: item.part_number,
        quantity: "",
        returned_quantity: 0,
        description: item.description,
        uom: item.uom,
        availableQty: item.quantity,
        serials: [],
      },
    ]);
  };

  const handleAddSerial = (idx: number) => {
    const val = (serialInputs[idx] || "").trim();
    if (!val) return;
    setEditableLines((prev) =>
      prev.map((l, i) =>
        i === idx ? { ...l, serials: [...l.serials, val] } : l
      )
    );
    setSerialInputs((prev) => ({ ...prev, [idx]: "" }));
  };

  const handleRemoveSerial = (lineIdx: number, serialIdx: number) => {
    setEditableLines((prev) =>
      prev.map((l, i) =>
        i === lineIdx
          ? { ...l, serials: l.serials.filter((_, si) => si !== serialIdx) }
          : l
      )
    );
  };

  const handleSave = async () => {
    if (!tempIssueId || !projectCode) return;

    try {
      setSaving(true);
      setError(null);
      const supabase = await createClient();

      // Validate
      if (!issuedTo.trim()) {
        setError("'Issued To' is required");
        return;
      }
      if (!expectedReturnDate) {
        setError("'Expected Return Date' is required");
        return;
      }

      const validLines = editableLines.filter(
        (l) => l.quantity && Number(l.quantity) > 0
      );
      if (validLines.length === 0) {
        setError("At least one item with a valid quantity is required");
        return;
      }

      for (const line of validLines) {
        const qty = Number(line.quantity);
        if (qty < line.returned_quantity) {
          setError(
            `Quantity for ${line.part_number} cannot be less than already returned (${line.returned_quantity})`
          );
          return;
        }
        if (qty > line.availableQty) {
          setError(
            `Insufficient stock for ${line.part_number}. Available: ${line.availableQty}, Requested: ${qty}`
          );
          return;
        }
      }

      // Update header
      const returnDate = new Date(expectedReturnDate + "T23:59:59").toISOString();
      const { error: hdrErr } = await supabase
        .from("temp_issues_headers")
        .update({
          issued_to: issuedTo.trim(),
          expected_return_date: returnDate,
          notes: notes.trim() || null,
        })
        .eq("temp_issue_id", tempIssueId);

      if (hdrErr) throw hdrErr;

      // Determine line changes
      const originalLineMap = new Map(
        originalLines.map((l) => [l.temp_issue_line_id, l])
      );
      const editedLineIds = new Set(
        validLines.filter((l) => l.temp_issue_line_id > 0).map((l) => l.temp_issue_line_id)
      );

      // Delete removed lines and restore stock
      for (const orig of originalLines) {
        if (!editedLineIds.has(orig.temp_issue_line_id)) {
          const restoreQty = orig.quantity - orig.returned_quantity;
          if (restoreQty > 0) {
            const { data: item, error: itemErr } = await supabase
              .from("items")
              .select("id, quantity")
              .eq("part_number", orig.part_number)
              .eq("project_code", orig.project_code)
              .maybeSingle();

            if (itemErr) throw itemErr;
            if (item) {
              const { error: updErr } = await supabase
                .from("items")
                .update({ quantity: (item.quantity ?? 0) + restoreQty })
                .eq("id", item.id);
              if (updErr) throw updErr;
            }
          }

          // Delete serials for this line
          await supabase
            .from("temp_issue_serials")
            .delete()
            .eq("temp_issue_line_id", orig.temp_issue_line_id);

          // Delete the line
          const { error: delErr } = await supabase
            .from("temp_issues_lines")
            .delete()
            .eq("temp_issue_line_id", orig.temp_issue_line_id);
          if (delErr) throw delErr;
        }
      }

      // Update existing lines and insert new lines
      for (const line of validLines) {
        const newQty = Number(line.quantity);

        if (line.temp_issue_line_id > 0) {
          // Existing line — adjust stock by difference
          const orig = originalLineMap.get(line.temp_issue_line_id);
          if (orig) {
            const qtyDiff = newQty - orig.quantity;
            if (qtyDiff !== 0) {
              const { data: item, error: itemErr } = await supabase
                .from("items")
                .select("id, quantity")
                .eq("part_number", line.part_number)
                .eq("project_code", projectCode)
                .maybeSingle();

              if (itemErr) throw itemErr;
              if (item) {
                const updatedQty = Math.max(0, (item.quantity ?? 0) - qtyDiff);
                const { error: updErr } = await supabase
                  .from("items")
                  .update({ quantity: updatedQty })
                  .eq("id", item.id);
                if (updErr) throw updErr;
              }
            }

            // Update line quantity
            const { error: lineErr } = await supabase
              .from("temp_issues_lines")
              .update({ quantity: newQty })
              .eq("temp_issue_line_id", line.temp_issue_line_id);
            if (lineErr) throw lineErr;

            // Update serials: delete old, insert new
            await supabase
              .from("temp_issue_serials")
              .delete()
              .eq("temp_issue_line_id", line.temp_issue_line_id);

            if (line.serials.length > 0) {
              const { error: serialErr } = await supabase
                .from("temp_issue_serials")
                .insert(
                  line.serials.map((sn) => ({
                    temp_issue_line_id: line.temp_issue_line_id,
                    serial_number: sn,
                  }))
                );
              if (serialErr) {
                console.error("Failed to update serials:", serialErr.message);
              }
            }
          }
        } else {
          // New line — decrement stock and insert
          const { data: item, error: itemErr } = await supabase
            .from("items")
            .select("id, quantity")
            .eq("part_number", line.part_number)
            .eq("project_code", projectCode)
            .maybeSingle();

          if (itemErr) throw itemErr;
          if (!item) throw new Error(`Item ${line.part_number} not found in project`);

          if ((item.quantity ?? 0) < newQty) {
            throw new Error(
              `Insufficient stock for ${line.part_number}. Available: ${item.quantity}, Requested: ${newQty}`
            );
          }

          const { error: stockErr } = await supabase
            .from("items")
            .update({ quantity: (item.quantity ?? 0) - newQty })
            .eq("id", item.id);
          if (stockErr) throw stockErr;

          const { data: newLineData, error: lineErr } = await supabase
            .from("temp_issues_lines")
            .insert({
              temp_issue_id: tempIssueId,
              part_number: line.part_number,
              project_code: projectCode,
              quantity: newQty,
              returned_quantity: 0,
            })
            .select("temp_issue_line_id")
            .single();
          if (lineErr) throw lineErr;

          // Insert serials for new line
          if (newLineData && line.serials.length > 0) {
            const { error: serialErr } = await supabase
              .from("temp_issue_serials")
              .insert(
                line.serials.map((sn) => ({
                  temp_issue_line_id: newLineData.temp_issue_line_id,
                  serial_number: sn,
                }))
              );
            if (serialErr) {
              console.error("Failed to save serials for new line:", serialErr.message);
            }
          }
        }
      }

      toast.success("Temporary issue updated successfully");
      onIssueUpdated?.();
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to update temporary issue");
    } finally {
      setSaving(false);
    }
  };

  if (!open || !tempIssueId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-hidden">
        <Card className="flex flex-col max-h-[90vh]">
          <CardHeader className="flex-row items-center justify-between flex-shrink-0">
            <CardTitle>Edit Temporary Issue #{tempIssueId}</CardTitle>
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </CardHeader>
          <CardContent className="overflow-y-auto flex-1">
            {error && (
              <div className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950 dark:border-red-800 dark:text-red-300">
                {error}
              </div>
            )}

            {loading ? (
              <div className="py-6 text-sm text-muted-foreground">
                Loading temporary issue...
              </div>
            ) : (
              <div className="space-y-6">
                {/* Header info */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground text-xs">Issue Time</Label>
                    <div className="text-sm mt-1">
                      {issueTime ? new Date(issueTime).toLocaleString() : "—"}
                    </div>
                  </div>
                  <div>
                    <Label className="text-muted-foreground text-xs">Project</Label>
                    <div className="text-sm mt-1">
                      {projectName || projectCode || "—"}
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="edit-issued-to">
                      Issued To <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="edit-issued-to"
                      value={issuedTo}
                      onChange={(e) => setIssuedTo(e.target.value)}
                      disabled={saving}
                    />
                  </div>
                  <div>
                    <Label htmlFor="edit-expected-return">
                      Expected Return Date <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="edit-expected-return"
                      type="date"
                      value={expectedReturnDate}
                      onChange={(e) => setExpectedReturnDate(e.target.value)}
                      disabled={saving}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label htmlFor="edit-notes">Notes</Label>
                    <Input
                      id="edit-notes"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional notes"
                      disabled={saving}
                    />
                  </div>
                </div>

                {/* Lines */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label>Items</Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAddItems(!showAddItems)}
                      disabled={saving}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Add Item
                    </Button>
                  </div>

                  {/* Add item picker */}
                  {showAddItems && (
                    <div className="mb-4 rounded-md border p-3 bg-muted/30">
                      <div className="flex items-center gap-2 mb-2">
                        <Input
                          placeholder="Search items by part number or description..."
                          value={addSearch}
                          onChange={(e) => setAddSearch(e.target.value)}
                          className="flex-1"
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowAddItems(false);
                            setAddSearch("");
                          }}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="max-h-[200px] overflow-y-auto">
                        {filteredAvailableItems.length > 0 ? (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Part Number</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead className="text-right">Available</TableHead>
                                <TableHead className="w-[80px]"></TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {filteredAvailableItems.slice(0, 10).map((item) => (
                                <TableRow key={item.part_number}>
                                  <TableCell className="font-medium text-sm">
                                    {item.part_number}
                                  </TableCell>
                                  <TableCell className="text-sm">
                                    {item.description || "—"}
                                  </TableCell>
                                  <TableCell className="text-right text-sm">
                                    {item.quantity}
                                  </TableCell>
                                  <TableCell>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleAddLine(item)}
                                    >
                                      Add
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        ) : (
                          <div className="py-4 text-center text-sm text-muted-foreground">
                            No available items found
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="rounded-md border max-h-[350px] overflow-y-auto">
                    <Table>
                      <TableHeader className="sticky top-0 bg-background z-10">
                        <TableRow>
                          <TableHead>Part Number</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead className="w-[70px]">UOM</TableHead>
                          <TableHead className="w-[120px] text-right">Quantity</TableHead>
                          <TableHead className="w-[80px] text-right">Returned</TableHead>
                          <TableHead className="w-[200px]">Serials</TableHead>
                          <TableHead className="w-[50px]"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {editableLines.length > 0 ? (
                          editableLines.map((line, idx) => (
                            <TableRow key={`${line.part_number}-${idx}`}>
                              <TableCell className="font-medium text-sm">
                                {line.part_number}
                              </TableCell>
                              <TableCell className="text-sm">
                                {line.description || "—"}
                              </TableCell>
                              <TableCell className="text-sm">
                                {line.uom || "—"}
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min={line.returned_quantity || 1}
                                  className="h-8 w-24 text-right"
                                  value={line.quantity}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditableLines((prev) =>
                                      prev.map((l, i) =>
                                        i === idx ? { ...l, quantity: val } : l
                                      )
                                    );
                                  }}
                                  disabled={saving}
                                />
                                <div className="mt-1 text-xs text-muted-foreground">
                                  Max: {line.availableQty}
                                </div>
                              </TableCell>
                              <TableCell className="text-right text-sm">
                                {line.returned_quantity}
                              </TableCell>
                              <TableCell>
                                <div className="space-y-1">
                                  {line.serials.map((sn, si) => (
                                    <div key={si} className="flex items-center gap-1">
                                      <span className="text-xs bg-muted px-2 py-1 rounded flex-1 truncate">
                                        {sn}
                                      </span>
                                      <button
                                        type="button"
                                        className="text-muted-foreground hover:text-destructive"
                                        onClick={() => handleRemoveSerial(idx, si)}
                                        disabled={saving}
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                  ))}
                                  <div className="flex items-center gap-1">
                                    <Input
                                      className="h-7 text-xs"
                                      placeholder="Serial #"
                                      value={serialInputs[idx] || ""}
                                      onChange={(e) =>
                                        setSerialInputs((prev) => ({
                                          ...prev,
                                          [idx]: e.target.value,
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          handleAddSerial(idx);
                                        }
                                      }}
                                      disabled={saving}
                                    />
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="h-7 w-7 p-0"
                                      onClick={() => handleAddSerial(idx)}
                                      disabled={saving}
                                    >
                                      <Plus className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                {line.returned_quantity === 0 ? (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemoveLine(idx)}
                                    disabled={saving}
                                    title="Remove line"
                                  >
                                    <Trash2 className="h-4 w-4 text-red-600" />
                                  </Button>
                                ) : null}
                              </TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell
                              colSpan={7}
                              className="h-24 text-center text-sm text-muted-foreground"
                            >
                              No items. Click &quot;Add Item&quot; to add items.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-3">
                  <Button onClick={handleSave} disabled={saving}>
                    {saving ? "Saving..." : "Save Changes"}
                  </Button>
                  <Button variant="outline" onClick={onClose} disabled={saving}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default EditTemporaryIssueModal;
