/**
 * Audit Logger Utility
 * Logs all changes to receipts and issues for audit trail
 */

import { createClient } from "@/lib/supabase/client";

export type DocumentType = 'RECEIPT' | 'ISSUE' | 'ITEM';
export type ChangeType = 'HEADER' | 'LINE_ADD' | 'LINE_UPDATE' | 'LINE_DELETE';

export interface AuditLogEntry {
  document_type: DocumentType;
  document_id: number;
  change_type: ChangeType;
  line_id?: number | null;
  field_name: string;
  old_value: string | null;
  new_value: string | null;
  changed_by?: string | null;
  notes?: string | null;
}

/**
 * Logs a single field change to the audit log
 */
export async function logFieldChange(entry: AuditLogEntry): Promise<void> {
  try {
    const supabase = await createClient();
    
    // Get current user if available
    const { data: { user } } = await supabase.auth.getUser();
    const changedBy = user?.email || user?.id || null;

    const { error } = await supabase
      .from('receipt_issue_audit_log')
      .insert({
        document_type: entry.document_type,
        document_id: entry.document_id,
        change_type: entry.change_type,
        line_id: entry.line_id ?? null,
        field_name: entry.field_name,
        old_value: entry.old_value,
        new_value: entry.new_value,
        changed_by: changedBy,
        notes: entry.notes ?? null,
      });

    if (error) {
      console.error('Failed to log audit entry:', error);
      // Don't throw - audit logging should not break the main operation
    }
  } catch (err) {
    console.error('Error logging audit entry:', err);
    // Don't throw - audit logging should not break the main operation
  }
}

/**
 * Logs multiple field changes in a batch
 */
export async function logFieldChanges(entries: AuditLogEntry[]): Promise<void> {
  try {
    const supabase = await createClient();
    
    // Get current user if available
    const { data: { user } } = await supabase.auth.getUser();
    const changedBy = user?.email || user?.id || null;

    const auditEntries = entries.map(entry => ({
      document_type: entry.document_type,
      document_id: entry.document_id,
      change_type: entry.change_type,
      line_id: entry.line_id ?? null,
      field_name: entry.field_name,
      old_value: entry.old_value,
      new_value: entry.new_value,
      changed_by: changedBy,
      notes: entry.notes ?? null,
    }));

    const { error } = await supabase
      .from('receipt_issue_audit_log')
      .insert(auditEntries);

    if (error) {
      console.error('Failed to log audit entries:', error);
      // Don't throw - audit logging should not break the main operation
    }
  } catch (err) {
    console.error('Error logging audit entries:', err);
    // Don't throw - audit logging should not break the main operation
  }
}

/**
 * Helper to serialize values for logging
 */
export function serializeValue(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

/**
 * Compare two objects and log all differences
 */
export async function logObjectChanges(
  documentType: DocumentType,
  documentId: number,
  changeType: ChangeType,
  oldObj: Record<string, unknown>,
  newObj: Record<string, unknown>,
  lineId?: number | null,
  notes?: string
): Promise<void> {
  const entries: AuditLogEntry[] = [];

  // Get all unique keys from both objects
  const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);

  for (const key of allKeys) {
    const oldVal = oldObj[key];
    const newVal = newObj[key];

    // Skip if values are the same
    if (JSON.stringify(oldVal) === JSON.stringify(newVal)) {
      continue;
    }

    entries.push({
      document_type: documentType,
      document_id: documentId,
      change_type: changeType,
      line_id: lineId,
      field_name: key,
      old_value: serializeValue(oldVal),
      new_value: serializeValue(newVal),
      notes: notes,
    });
  }

  if (entries.length > 0) {
    await logFieldChanges(entries);
  }
}

