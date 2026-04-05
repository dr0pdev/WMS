"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { CheckCircle2, AlertTriangle, Loader2, RefreshCw } from "lucide-react";

type DocumentType = "receipt" | "issue";

type ValidationResult = {
  item_id: number;
  part_number: string;
  description: string;
  project_code: number | null;
  current_qty: number;
  total_received: number;
  total_issued: number;
  expected_qty: number;
  difference: number;
  directly_added: boolean;
};

type ValidateReversalModalProps = {
  open: boolean;
  onClose: () => void;
  documentType: DocumentType;
  documentId: number | null;
};

export function ValidateReversalModal({
  open,
  onClose,
  documentType,
  documentId,
}: ValidateReversalModalProps) {
  const [results, setResults] = useState<ValidationResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastDocRef = useRef<string | null>(null);

  const runValidation = useCallback(async () => {
    if (!documentId) return;

    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();

      const linesTable =
        documentType === "receipt" ? "receipt_lines" : "issues_lines";
      const idColumn =
        documentType === "receipt" ? "receipt_id" : "issue_id";

      const { data: docLines, error: linesErr } = await supabase
        .from(linesTable)
        .select("item_id, quantity")
        .eq(idColumn, documentId);

      if (linesErr) throw linesErr;
      if (!docLines || docLines.length === 0) {
        setResults([]);
        return;
      }

      const itemIds = Array.from(
        new Set(
          (docLines as Array<{ item_id: number }>).map((l) => l.item_id)
        )
      );

      const { data: items, error: itemsErr } = await supabase
        .from("items")
        .select("id, part_number, description, quantity, project_code")
        .in("id", itemIds);

      if (itemsErr) throw itemsErr;

      const itemMap = new Map(
        (
          items as Array<{
            id: number;
            part_number: string;
            description: string;
            quantity: number;
            project_code: number | null;
          }>
        ).map((it) => [it.id, it])
      );

      const { data: allReceiptLines, error: rlErr } = await supabase
        .from("receipt_lines")
        .select("item_id, quantity, receipt_headers!inner(reversed)")
        .in("item_id", itemIds);

      if (rlErr) throw rlErr;

      const { data: allIssueLines, error: ilErr } = await supabase
        .from("issues_lines")
        .select("item_id, quantity, issues_headers!inner(is_reversed)")
        .in("item_id", itemIds);

      if (ilErr) throw ilErr;

      const receivedByItem = new Map<number, number>();
      for (const rl of (allReceiptLines as unknown as Array<{
        item_id: number;
        quantity: number;
        receipt_headers: { reversed: boolean | null };
      }>) || []) {
        if (rl.receipt_headers.reversed) continue;
        receivedByItem.set(
          rl.item_id,
          (receivedByItem.get(rl.item_id) || 0) + rl.quantity
        );
      }

      const issuedByItem = new Map<number, number>();
      for (const il of (allIssueLines as unknown as Array<{
        item_id: number;
        quantity: number;
        issues_headers: { is_reversed: boolean | null };
      }>) || []) {
        if (il.issues_headers.is_reversed) continue;
        issuedByItem.set(
          il.item_id,
          (issuedByItem.get(il.item_id) || 0) + il.quantity
        );
      }

      const validationResults: ValidationResult[] = itemIds.map(
        (itemId) => {
          const item = itemMap.get(itemId);
          const totalReceived = receivedByItem.get(itemId) || 0;
          const totalIssued = issuedByItem.get(itemId) || 0;
          const directlyAdded = totalReceived === 0;
          const expectedQty = totalReceived - totalIssued;
          const currentQty = item?.quantity ?? 0;

          return {
            item_id: itemId,
            part_number: item?.part_number || "Unknown",
            description: item?.description || "",
            project_code: item?.project_code ?? null,
            current_qty: currentQty,
            total_received: totalReceived,
            total_issued: totalIssued,
            expected_qty: expectedQty,
            difference: directlyAdded ? 0 : currentQty - expectedQty,
            directly_added: directlyAdded,
          };
        }
      );

      setResults(validationResults);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Validation failed");
    } finally {
      setLoading(false);
    }
  }, [documentId, documentType]);

  useEffect(() => {
    if (!open || !documentId) {
      setResults([]);
      setError(null);
      setLoading(false);
      lastDocRef.current = null;
      return;
    }

    const key = `${documentType}-${documentId}`;
    if (lastDocRef.current === key) return;
    lastDocRef.current = key;

    setResults([]);
    setError(null);
    runValidation();
  }, [open, documentId, documentType, runValidation]);

  const validatableResults = results.filter((r) => !r.directly_added);
  const directlyAddedResults = results.filter((r) => r.directly_added);
  const hasInconsistencies = validatableResults.some((r) => r.difference !== 0);
  const label = documentType === "receipt" ? "Receipt" : "Issue";

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>
              Validate {label} #{documentId}
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  lastDocRef.current = null;
                  setResults([]);
                  setError(null);
                  runValidation();
                }}
                disabled={loading}
                title="Re-validate"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              </Button>
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
                {error}
              </div>
            )}

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Validating quantities...
              </div>
            ) : results.length === 0 && !error ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                No items found on this {label.toLowerCase()}.
              </div>
            ) : results.length > 0 ? (
              <div className="space-y-4">
                {hasInconsistencies ? (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950">
                    <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div className="text-sm">
                      <span className="font-semibold text-amber-800 dark:text-amber-200">
                        Inconsistencies found.
                      </span>{" "}
                      <span className="text-amber-700 dark:text-amber-300">
                        {validatableResults.filter((r) => r.difference !== 0).length}{" "}
                        of {validatableResults.length} item(s) have mismatched
                        quantities.
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 dark:border-green-800 dark:bg-green-950">
                    <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400 shrink-0" />
                    <span className="text-sm font-semibold text-green-800 dark:text-green-200">
                      All quantities are consistent.
                    </span>
                  </div>
                )}

                {directlyAddedResults.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {directlyAddedResults.length} item(s) were directly added to the
                    system (no receipts) and are excluded from validation.
                  </p>
                )}

                <div className="rounded-md border max-h-[400px] overflow-y-auto">
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur-sm">
                      <TableRow>
                        <TableHead>Part Number</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="text-right">Current Qty</TableHead>
                        <TableHead className="text-right">Total Received</TableHead>
                        <TableHead className="text-right">Total Issued</TableHead>
                        <TableHead className="text-right">Expected Qty</TableHead>
                        <TableHead className="text-right">Difference</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {results.map((r) => (
                        <TableRow
                          key={r.item_id}
                          className={
                            r.directly_added
                              ? "opacity-50"
                              : r.difference !== 0
                                ? "bg-red-50/70 dark:bg-red-500/10"
                                : ""
                          }
                        >
                          <TableCell className="font-medium">
                            {r.part_number}
                          </TableCell>
                          <TableCell className="max-w-[180px] truncate">
                            {r.description}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {r.current_qty}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {r.directly_added ? "—" : r.total_received}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {r.directly_added ? "—" : r.total_issued}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {r.directly_added ? "—" : r.expected_qty}
                          </TableCell>
                          <TableCell
                            className={`text-right font-mono font-semibold ${
                              !r.directly_added && r.difference !== 0
                                ? "text-red-600 dark:text-red-400"
                                : ""
                            }`}
                          >
                            {r.directly_added
                              ? "—"
                              : r.difference > 0
                                ? `+${r.difference}`
                                : r.difference}
                          </TableCell>
                          <TableCell>
                            {r.directly_added ? (
                              <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-secondary text-secondary-foreground">
                                Direct
                              </span>
                            ) : r.difference !== 0 ? (
                              <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300">
                                Mismatch
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-300">
                                OK
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default ValidateReversalModal;
