"use client";

import { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { useDebounce } from "@/lib/hooks/useDebounce";
import { Search, Calendar, User, FileText, RefreshCw } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";

type AuditLogEntry = {
  audit_id: number;
  document_type: 'RECEIPT' | 'ISSUE' | 'ITEM';
  document_id: number;
  change_type: 'HEADER' | 'LINE_ADD' | 'LINE_UPDATE' | 'LINE_DELETE';
  line_id: number | null;
  field_name: string;
  old_value: string | null;
  new_value: string | null;
  changed_by: string | null;
  changed_at: string;
  notes: string | null;
};

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterDocumentType, setFilterDocumentType] = useState<string>("all");
  const [filterChangeType, setFilterChangeType] = useState<string>("all");
  const [filterDocumentId, setFilterDocumentId] = useState("");
  const [filterReason, setFilterReason] = useState("");
  const [groupByDocument, setGroupByDocument] = useState(false);
  
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  const debouncedDocumentId = useDebounce(filterDocumentId, 300);
  const debouncedReason = useDebounce(filterReason, 300);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = await createClient();
      
      const query = supabase
        .from("receipt_issue_audit_log")
        .select("*")
        .order("changed_at", { ascending: false })
        .limit(1000);

      const { data, error: fetchError } = await query;

      if (fetchError) throw fetchError;
      setLogs((data || []) as AuditLogEntry[]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  // Filter logs
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      // Document type filter
      if (filterDocumentType !== "all" && log.document_type !== filterDocumentType) {
        return false;
      }
      
      // Change type filter
      if (filterChangeType !== "all" && log.change_type !== filterChangeType) {
        return false;
      }
      
      // Document ID filter
      if (debouncedDocumentId && String(log.document_id) !== debouncedDocumentId) {
        return false;
      }

      // Reason / Notes filter
      if (debouncedReason) {
        const reasonLower = debouncedReason.toLowerCase();
        if (!log.notes?.toLowerCase().includes(reasonLower)) {
          return false;
        }
      }
      
      // Search query filter (searches in field_name, old_value, new_value, changed_by, notes)
      if (debouncedSearchQuery) {
        const searchLower = debouncedSearchQuery.toLowerCase();
        const matchesField = log.field_name.toLowerCase().includes(searchLower);
        const matchesOldValue = log.old_value?.toLowerCase().includes(searchLower) || false;
        const matchesNewValue = log.new_value?.toLowerCase().includes(searchLower) || false;
        const matchesUser = log.changed_by?.toLowerCase().includes(searchLower) || false;
        const matchesNotes = log.notes?.toLowerCase().includes(searchLower) || false;
        
        if (!matchesField && !matchesOldValue && !matchesNewValue && !matchesUser && !matchesNotes) {
          return false;
        }
      }
      
      return true;
    });
  }, [logs, filterDocumentType, filterChangeType, debouncedDocumentId, debouncedReason, debouncedSearchQuery]);

  const formatValue = (value: string | null): { display: string; isJson: boolean } => {
    if (value === null || value === undefined) return { display: "—", isJson: false };
    try {
      // Try to parse as JSON for complex objects
      const parsed = JSON.parse(value);
      if (typeof parsed === 'object') {
        return { display: JSON.stringify(parsed, null, 2), isJson: true };
      }
      return { display: String(value), isJson: false };
    } catch {
      return { display: String(value), isJson: false };
    }
  };

  const getChangeTypeBadgeVariant = (changeType: string): "default" | "secondary" | "destructive" | "outline" => {
    switch (changeType) {
      case 'LINE_DELETE':
        return 'destructive';
      case 'LINE_ADD':
        return 'default';
      case 'LINE_UPDATE':
        return 'secondary';
      case 'HEADER':
        return 'outline';
      default:
        return 'outline';
    }
  };

  const getDocumentTypeColor = (docType: string): string => {
    if (docType === 'RECEIPT') return 'text-blue-600';
    if (docType === 'ISSUE') return 'text-green-600';
    return 'text-purple-600';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Audit Logs</h1>
          <p className="text-muted-foreground">
            View all changes made to receipts, issues, and direct item adjustments
          </p>
        </div>
        <Button onClick={fetchLogs} variant="outline">
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Change History</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="mb-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search logs..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by reason..."
                  value={filterReason}
                  onChange={(e) => setFilterReason(e.target.value)}
                  className="pl-10"
                />
              </div>
              
              <Select value={filterDocumentType} onValueChange={setFilterDocumentType}>
                <SelectTrigger>
                  <SelectValue placeholder="Document Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Documents</SelectItem>
                  <SelectItem value="RECEIPT">Receipts</SelectItem>
                  <SelectItem value="ISSUE">Issues</SelectItem>
                  <SelectItem value="ITEM">Items</SelectItem>
                </SelectContent>
              </Select>

              <Select value={filterChangeType} onValueChange={setFilterChangeType}>
                <SelectTrigger>
                  <SelectValue placeholder="Change Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Changes</SelectItem>
                  <SelectItem value="HEADER">Header</SelectItem>
                  <SelectItem value="LINE_ADD">Line Added</SelectItem>
                  <SelectItem value="LINE_UPDATE">Line Updated</SelectItem>
                  <SelectItem value="LINE_DELETE">Line Deleted</SelectItem>
                </SelectContent>
              </Select>

              <Input
                placeholder="Document ID"
                value={filterDocumentId}
                onChange={(e) => setFilterDocumentId(e.target.value)}
                type="number"
              />

              {(filterDocumentType !== "all" || filterChangeType !== "all" || filterDocumentId || filterReason || searchQuery) && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setFilterDocumentType("all");
                    setFilterChangeType("all");
                    setFilterDocumentId("");
                    setFilterReason("");
                    setSearchQuery("");
                  }}
                >
                  Clear Filters
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="groupByDocument"
                checked={groupByDocument}
                onCheckedChange={(checked) => setGroupByDocument(checked === true)}
              />
              <label htmlFor="groupByDocument" className="text-sm cursor-pointer">
                Group by Document
              </label>
            </div>
          </div>

          {error ? (
            <div className="rounded-md border p-4 text-sm text-red-600 border-red-200 bg-red-50">{error}</div>
          ) : loading ? (
            <div className="py-8 text-sm text-muted-foreground text-center">Loading audit logs...</div>
          ) : (
            <div className="rounded-md border">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Document</TableHead>
                      <TableHead>Change Type</TableHead>
                      <TableHead>Field</TableHead>
                      <TableHead>Old Value</TableHead>
                      <TableHead>New Value</TableHead>
                      <TableHead>Changed By</TableHead>
                      <TableHead>Reason / Notes</TableHead>
                      <TableHead>Line ID</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLogs.length ? (
                      filteredLogs.map((log) => (
                        <TableRow key={log.audit_id}>
                          <TableCell className="whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <Calendar className="h-4 w-4 text-muted-foreground" />
                              <div>
                                <div className="text-sm font-medium">
                                  {new Date(log.changed_at).toLocaleDateString()}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {new Date(log.changed_at).toLocaleTimeString()}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <FileText className={`h-4 w-4 ${getDocumentTypeColor(log.document_type)}`} />
                              <div>
                                <div className={`font-medium ${getDocumentTypeColor(log.document_type)}`}>
                                  {log.document_type}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  ID: {log.document_id}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={getChangeTypeBadgeVariant(log.change_type)}>
                              {log.change_type.replace('_', ' ')}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{log.field_name}</div>
                          </TableCell>
                          <TableCell>
                            <div className="max-w-xs max-h-32 overflow-auto">
                              {(() => {
                                const formatted = formatValue(log.old_value);
                                return formatted.isJson ? (
                                  <pre className="text-xs bg-red-50 border border-red-200 p-2 rounded whitespace-pre-wrap break-words font-mono">
                                    {formatted.display}
                                  </pre>
                                ) : (
                                  <div className="text-xs bg-red-50 border border-red-200 p-2 rounded break-words">
                                    {formatted.display}
                                  </div>
                                );
                              })()}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="max-w-xs max-h-32 overflow-auto">
                              {(() => {
                                const formatted = formatValue(log.new_value);
                                return formatted.isJson ? (
                                  <pre className="text-xs bg-green-50 border border-green-200 p-2 rounded whitespace-pre-wrap break-words font-mono">
                                    {formatted.display}
                                  </pre>
                                ) : (
                                  <div className="text-xs bg-green-50 border border-green-200 p-2 rounded break-words">
                                    {formatted.display}
                                  </div>
                                );
                              })()}
                            </div>
                          </TableCell>
                          <TableCell>
                            {log.changed_by ? (
                              <div className="flex items-center gap-2">
                                <User className="h-4 w-4 text-muted-foreground" />
                                <span className="text-sm">{log.changed_by}</span>
                              </div>
                            ) : (
                              <span className="text-sm text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {log.notes ? (
                              <div className="max-w-xs text-sm text-muted-foreground whitespace-pre-wrap break-words">
                                {log.notes}
                              </div>
                            ) : (
                              <span className="text-sm text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {log.line_id ? (
                              <span className="text-sm font-mono">{log.line_id}</span>
                            ) : (
                              <span className="text-sm text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={9} className="h-24 text-center text-sm text-muted-foreground">
                          {logs.length === 0
                            ? "No audit logs found."
                            : "No logs match your filters."}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              
              {filteredLogs.length > 0 && (
                <div className="px-4 py-3 border-t bg-muted/50">
                  <div className="text-sm text-muted-foreground">
                    Showing {filteredLogs.length} of {logs.length} log entries
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

