"use client";

import { useState, useEffect, useMemo, Fragment } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { Printer, Search, FileText, Package, User, RefreshCw, Layers } from "lucide-react";
import { toast } from "sonner";

type SupabaseClient = ReturnType<typeof createClient>;
type DocumentType = "receipt" | "issue" | "temp_issue" | "item" | "vendor" | "daily_in_out" | "item_group_summary" | "person_items_report" | "pending_returns" | "item_pending_report";

// Type guard helpers for Supabase responses
function isArray<T>(value: T | T[] | null | undefined): value is T[] {
  return Array.isArray(value);
}

function isSingle<T>(value: T | T[] | null | undefined): value is T {
  return !isArray(value) && value !== null && value !== undefined;
}

function normalizeRelation<T>(value: T | T[] | null | undefined): T | null {
  if (isArray(value)) {
    return value.length > 0 ? value[0] : null;
  }
  return isSingle(value) ? value : null;
}

// Utility function for safe print window handling
function openPrintWindow(html: string, onError: (error: string) => void): Window | null {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    onError('Unable to open print tab - popup may be blocked');
    return null;
  }

  try {
    printWindow.document.write(html);
    printWindow.document.close();
    
    // Single, reliable print trigger with cleanup
    let printTriggered = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    
    const triggerPrint = () => {
      if (printTriggered || !printWindow || printWindow.closed) return;
      printTriggered = true;
      
      // Clear any pending timeout
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      
      try {
        printWindow.focus();
        printWindow.print();
      } catch (error) {
        console.error('Print error:', error);
        onError('Failed to trigger print dialog');
      }
    };
    
    // Use onload as primary trigger, with fallback timeout
    printWindow.onload = () => {
      timeoutId = setTimeout(triggerPrint, 100);
    };
    
    // Fallback timeout in case onload doesn't fire
    timeoutId = setTimeout(triggerPrint, 1000);
    
    // Cleanup function - close window after print (optional, can be called manually)
    const cleanup = () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      // Note: We don't auto-close the window as user might want to review
      // But we provide the cleanup function for manual use
    };
    
    // Store cleanup on window for potential manual cleanup
    (printWindow as Window & { __printCleanup?: () => void }).__printCleanup = cleanup;
    
    return printWindow;
  } catch (error) {
    printWindow.close();
    onError('Failed to write print content: ' + (error instanceof Error ? error.message : 'Unknown error'));
    return null;
  }
}

type ReceiptData = {
  header: {
    receipt_id: number;
    created_at: string;
    po_number: string | null;
    po_type: string | null;
    project_code: string | null;
    vendor_id: string | null;
    igp_number: string | null;
    so_number: string | null;
    notes: string | null;
    projects?: { project_name: string } | null;
    vendors?: { vendor_name: string } | null;
  };
  lines: Array<{
    receipt_line_id: number;
    item_id: number;
    part_number: string;
    quantity: number;
    description: string | null;
    uom: string | null;
    serials: Array<{ serial_id: number; serial_number: string }>;
  }>;
};

type IssueData = {
  header: {
    issue_id: number;
    issue_date: string;
    project_code: string | null;
    ogp_number: string | null;
    dc_number: string | null;
    so_number: string | null;
    notes: string | null;
    reference_number?: string | null;
    projects?: { project_name: string } | null;
  };
  lines: Array<{
    issue_line_id: number;
    item_id: number;
    part_number: string;
    quantity: number;
    description: string | null;
    uom: string | null;
    serials: Array<{ serial_id: number; serial_number: string }>;
    igp_numbers: string[];
  }>;
};

type TempIssueData = {
  header: {
    temp_issue_id: number;
    issue_time: string;
    issued_to: string | null;
    expected_return_date: string | null;
    status: string | null;
    notes: string | null;
    project_code: number | null;
    project_name: string | null;
  };
  lines: Array<{
    temp_issue_line_id: number;
    part_number: string;
    quantity: number;
    returned_quantity: number;
    description: string | null;
    uom: string | null;
  }>;
};

type ItemData = {
  item: {
    id: number;
    part_number: string;
    description: string;
    uom: string;
    quantity: number;
    item_group_name: string | null;
    project_name: string | null;
    project_code: string | null;
    item_location: string | null;
  };
  receipts: Array<{
    receipt_id: number;
    receipt_date: string;
    po_number: string | null;
    igp_number: string | null;
    quantity: number;
    vendor_name: string | null;
  }>;
  issues: Array<{
    issue_id: number;
    issue_date: string;
    ogp_number: string | null;
    dc_number: string | null;
    quantity: number;
    project_name: string | null;
  }>;
};

type VendorData = {
  vendor: {
    vendor_id: number;
    vendor_name: string;
  };
  items: Array<{
    receipt_line_id: number;
    part_number: string;
    description: string;
    quantity: number;
    po_number: string | null;
    igp_number: string | null;
  }>;
};

type DailyInOutData = {
  startDate: string;
  endDate: string;
  issues: Array<{
    issue_id: number;
    issue_date: string;
    ogp_number: string | null;
    part_number: string;
    description: string | null;
    project_name: string | null;
    quantity: number;
  }>;
  receipts: Array<{
    receipt_id: number;
    receipt_date: string;
    igp_number: string | null;
    part_number: string;
    description: string | null;
    project_name: string | null;
    quantity: number;
  }>;
};

type DailyInOutPrintMode = "inward" | "outward" | "both";

type ItemGroupSummaryData = {
  summary: Array<{
    item_group_id: number | null;
    item_group_name: string | null;
    part_number: string;
    description: string | null;
    total_quantity: number;
  }>;
};

type PersonItemsReportData = {
  personName: string;
  items: Array<{
    part_number: string;
    description: string | null;
    uom: string | null;
    project_name: string | null;
    total_issued: number;
    total_returned: number;
    pending: number;
    serials: string[];
    issues: Array<{
      temp_issue_id: number;
      issue_time: string;
      quantity: number;
      returned_quantity: number;
      status: string | null;
    }>;
  }>;
  summary: {
    total_issues: number;
    total_items: number;
    total_issued: number;
    total_returned: number;
    total_pending: number;
  };
};

type PendingReturnsData = {
  persons: Array<{
    issued_to: string;
    items: Array<{
      part_number: string;
      description: string | null;
      uom: string | null;
      project_name: string | null;
      total_issued: number;
      total_returned: number;
      pending: number;
      temp_issue_id: number;
      issue_time: string;
      expected_return_date: string | null;
      is_overdue: boolean;
      serials: string[];
    }>;
    total_pending: number;
  }>;
  summary: {
    total_persons: number;
    total_items: number;
    total_pending_qty: number;
    total_overdue_items: number;
  };
};

type ItemPendingReportData = {
  items: Array<{
    part_number: string;
    description: string | null;
    uom: string | null;
    project_name: string | null;
    total_issued: number;
    total_returned: number;
    total_pending: number;
    holders: Array<{
      issued_to: string;
      temp_issue_id: number;
      issue_time: string;
      expected_return_date: string | null;
      quantity: number;
      returned_quantity: number;
      pending: number;
      is_overdue: boolean;
      serials: string[];
    }>;
  }>;
  summary: {
    total_unique_items: number;
    total_pending_qty: number;
    total_holders: number;
    total_overdue: number;
  };
};

type PrintEditorProps = {
  initialType?: DocumentType;
  initialId?: string;
};

export function PrintEditor({ initialType, initialId }: PrintEditorProps = {}) {
  const [documentType, setDocumentType] = useState<DocumentType>(initialType || "receipt");
  const [recordId, setRecordId] = useState<string>(initialId || "");
  const [loading, setLoading] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [initialFetchDone, setInitialFetchDone] = useState(false);

  // Receipt state
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [receiptOptions, setReceiptOptions] = useState<Array<{ receipt_id: number; igp_number: string | null }>>([]);

  // Issue state
  const [issueData, setIssueData] = useState<IssueData | null>(null);
  const [issueOptions, setIssueOptions] = useState<Array<{ issue_id: number; ogp_number: string | null }>>([]);

  // Temp Issue state
  const [tempIssueData, setTempIssueData] = useState<TempIssueData | null>(null);
  const [tempIssueOptions, setTempIssueOptions] = useState<Array<{ temp_issue_id: number }>>([]);

  // Item state
  const [itemData, setItemData] = useState<ItemData | null>(null);
  const [itemOptions, setItemOptions] = useState<Array<{ id: number; part_number: string }>>([]);

  // Vendor state
  const [vendorData, setVendorData] = useState<VendorData | null>(null);
  const [vendorOptions, setVendorOptions] = useState<Array<{ vendor_id: number; vendor_name: string }>>([]);

  // Daily In/Out state
  const [dailyInOutData, setDailyInOutData] = useState<DailyInOutData | null>(null);
  const [selectedStartDate, setSelectedStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedEndDate, setSelectedEndDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [dailyInOutPrintMode, setDailyInOutPrintMode] = useState<DailyInOutPrintMode>("both");

  // Item Group Summary state
  const [itemGroupSummaryData, setItemGroupSummaryData] = useState<ItemGroupSummaryData | null>(null);

  // Person Items Report state
  const [personItemsReportData, setPersonItemsReportData] = useState<PersonItemsReportData | null>(null);
  const [selectedPersonName, setSelectedPersonName] = useState<string>("");
  const [personOptions, setPersonOptions] = useState<string[]>([]);

  // Pending Returns state
  const [pendingReturnsData, setPendingReturnsData] = useState<PendingReturnsData | null>(null);

  // Item Pending Report state
  const [itemPendingReportData, setItemPendingReportData] = useState<ItemPendingReportData | null>(null);

  // Load options for dropdowns
  useEffect(() => {
    const loadOptions = async () => {
      const supabase = await createClient();
      
      if (documentType === "receipt") {
        const { data } = await supabase
          .from("receipt_headers")
          .select("receipt_id, igp_number")
          .order("receipt_id", { ascending: false })
          .limit(100);
        setReceiptOptions(data || []);
      } else if (documentType === "issue") {
        const { data } = await supabase
          .from("issues_headers")
          .select("issue_id, ogp_number")
          .order("issue_id", { ascending: false })
          .limit(100);
        setIssueOptions(data || []);
      } else if (documentType === "temp_issue") {
        const { data } = await supabase
          .from("temp_issues_headers")
          .select("temp_issue_id")
          .order("temp_issue_id", { ascending: false })
          .limit(100);
        setTempIssueOptions(data || []);
      } else if (documentType === "item") {
        const { data } = await supabase
          .from("items")
          .select("id, part_number")
          .order("part_number", { ascending: true })
          .limit(500);
        setItemOptions(data || []);
      } else if (documentType === "vendor") {
        const { data } = await supabase
          .from("vendors")
          .select("vendor_id, vendor_name")
          .order("vendor_name", { ascending: true });
        setVendorOptions(data || []);
      } else if (documentType === "daily_in_out") {
        // No options needed for daily in/out - uses date picker
      } else if (documentType === "item_group_summary") {
        // No options needed for item group summary - fetches all items
      } else if (documentType === "person_items_report") {
        const { data } = await supabase
          .from("temp_issues_headers")
          .select("issued_to")
          .not("issued_to", "is", null)
          .order("issued_to", { ascending: true });
        const uniqueNames = [...new Set((data || []).map((d: { issued_to: string }) => d.issued_to).filter(Boolean))];
        setPersonOptions(uniqueNames as string[]);
      } else if (documentType === "pending_returns") {
        // No options needed - fetches all pending returns
      } else if (documentType === "item_pending_report") {
        // No options needed - fetches all pending items
      }
    };

    loadOptions();
    if (!initialType || initialFetchDone) {
      setRecordId("");
      setDataLoaded(false);
    }
  }, [documentType, initialType, initialFetchDone]);

  // Auto-fetch when navigated with initial params
  useEffect(() => {
    if (initialType && initialId && !initialFetchDone) {
      setInitialFetchDone(true);
      setDocumentType(initialType);
      setRecordId(initialId);

      const autoFetch = async () => {
        setLoading(true);
        try {
          const supabase = await createClient();
          if (initialType === "receipt") {
            await fetchReceiptData(Number(initialId), supabase);
          } else if (initialType === "issue") {
            await fetchIssueData(Number(initialId), supabase);
          } else if (initialType === "temp_issue") {
            await fetchTempIssueData(Number(initialId), supabase);
          }
          setDataLoaded(true);
          toast.success("Record loaded successfully");
        } catch (error) {
          console.error("Error fetching record:", error);
          toast.error("Failed to fetch record: " + (error instanceof Error ? error.message : "Unknown error"));
        } finally {
          setLoading(false);
        }
      };
      autoFetch();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialType, initialId]);

  const fetchRecord = async () => {
    if (documentType === "daily_in_out") {
      if (!selectedStartDate || !selectedEndDate) {
        toast.error("Please select both start and end dates");
        return;
      }
      if (new Date(selectedStartDate) > new Date(selectedEndDate)) {
        toast.error("Start date must be before or equal to end date");
        return;
      }
    } else if (documentType === "item_group_summary") {
      // No validation needed - fetches all items
    } else if (documentType === "person_items_report") {
      if (!selectedPersonName.trim()) {
        toast.error("Please select or enter a person name");
        return;
      }
    } else if (documentType === "pending_returns") {
      // No validation needed
    } else if (documentType === "item_pending_report") {
      // No validation needed
    } else {
      if (!recordId) {
        toast.error("Please select a record ID");
        return;
      }
    }

    setLoading(true);
    try {
      const supabase = await createClient();

      if (documentType === "receipt") {
        await fetchReceiptData(Number(recordId), supabase);
      } else if (documentType === "issue") {
        await fetchIssueData(Number(recordId), supabase);
      } else if (documentType === "temp_issue") {
        await fetchTempIssueData(Number(recordId), supabase);
      } else if (documentType === "item") {
        await fetchItemData(Number(recordId), supabase);
      } else if (documentType === "vendor") {
        await fetchVendorData(Number(recordId), supabase);
      } else if (documentType === "daily_in_out") {
        await fetchDailyInOutData(selectedStartDate, selectedEndDate, supabase);
      } else if (documentType === "item_group_summary") {
        await fetchItemGroupSummaryData(supabase);
      } else if (documentType === "person_items_report") {
        await fetchPersonItemsReportData(selectedPersonName.trim(), supabase);
      } else if (documentType === "pending_returns") {
        await fetchPendingReturnsData(supabase);
      } else if (documentType === "item_pending_report") {
        await fetchItemPendingReportData(supabase);
      }

      setDataLoaded(true);
      toast.success("Record loaded successfully");
    } catch (error) {
      console.error("Error fetching record:", error);
      toast.error("Failed to fetch record: " + (error instanceof Error ? error.message : "Unknown error"));
    } finally {
      setLoading(false);
    }
  };

  const fetchReceiptData = async (receiptId: number, supabase: SupabaseClient) => {
    const { data: headerData, error: headerError } = await supabase
      .from("receipt_headers")
      .select(`
        receipt_id,
        created_at,
        po_number,
        po_type,
        project_code,
        vendor_id,
        igp_number,
        so_number,
        notes,
        projects:projects!project_code (
          project_name
        ),
        vendors:vendors!vendor_id (
          vendor_name
        )
      `)
      .eq("receipt_id", receiptId)
      .single();

    if (headerError) throw headerError;

    const { data: linesData } = await supabase
      .from("receipt_lines")
      .select("receipt_line_id, item_id, quantity")
      .eq("receipt_id", receiptId)
      .order("receipt_line_id", { ascending: true });

    type ReceiptLine = { receipt_line_id: number; item_id: number; quantity: number };
    type ItemData = { id: number; part_number: string; description: string | null; uom: string | null };
    
    const itemIds = Array.from(new Set(((linesData || []) as ReceiptLine[]).map((l) => l.item_id)));
    let itemIdToData: Record<number, { part_number: string; description: string | null; uom: string | null }> = {};

    if (itemIds.length > 0) {
      const { data: itemsData } = await supabase
        .from("items")
        .select("id, part_number, description, uom")
        .in("id", itemIds);
      
      itemIdToData = Object.fromEntries(
        ((itemsData || []) as ItemData[]).map((it) => [it.id, { part_number: it.part_number, description: it.description, uom: it.uom }])
      );
    }

    const linesWithSerials = await Promise.all(((linesData || []) as ReceiptLine[]).map(async (line) => {
      const { data: serialsData } = await supabase
        .from("item_serials")
        .select("serial_id, serial_number")
        .eq("item_id", line.item_id)
        .eq("receipt_id", receiptId);

      const itemData = itemIdToData[line.item_id] || { part_number: "", description: null, uom: null };
      
      return {
        receipt_line_id: line.receipt_line_id,
        item_id: line.item_id,
        part_number: itemData.part_number,
        quantity: line.quantity,
        description: itemData.description,
        uom: itemData.uom,
        serials: serialsData || []
      };
    }));

    // Normalize header data - Supabase returns arrays for relations, we need single objects
    if (!headerData) {
      throw new Error('Receipt header data is missing');
    }
    
    const normalizedHeader: ReceiptData['header'] = {
      receipt_id: headerData.receipt_id,
      created_at: headerData.created_at,
      po_number: headerData.po_number ?? null,
      po_type: headerData.po_type ?? null,
      project_code: headerData.project_code ?? null,
      vendor_id: headerData.vendor_id ?? null,
      igp_number: headerData.igp_number ?? null,
      so_number: headerData.so_number ?? null,
      notes: headerData.notes ?? null,
      projects: normalizeRelation(headerData.projects),
      vendors: normalizeRelation(headerData.vendors),
    };
    
    setReceiptData({
      header: normalizedHeader,
      lines: linesWithSerials
    });
  };

  const fetchIssueData = async (issueId: number, supabase: SupabaseClient) => {
    const { data: headerData, error: headerError } = await supabase
      .from("issues_headers")
      .select(`
        issue_id,
        issue_date,
        project_code,
        ogp_number,
        dc_number,
        so_number,
        notes,
        projects:projects!project_code (
          project_name
        )
      `)
      .eq("issue_id", issueId)
      .single();

    if (headerError) throw headerError;

    const { data: linesData } = await supabase
      .from("issues_lines")
      .select(`
        issue_line_id,
        item_id,
        quantity,
        items:items!item_id (
          part_number,
          description,
          uom
        )
      `)
      .eq("issue_id", issueId)
      .order("issue_line_id", { ascending: true });

    const lineIds = (linesData || []).map((l) => l?.issue_line_id).filter((id): id is number => id !== undefined);
    let serialsData: Array<{ issue_line_id: number; item_serials: { serial_id: number; serial_number: string } | { serial_id: number; serial_number: string }[] | null }> = [];
    
    if (lineIds.length > 0) {
      const { data: serials } = await supabase
        .from("issue_serials")
        .select(`
          issue_line_id,
          item_serials:item_serials!inner (
            serial_id,
            serial_number
          )
        `)
        .in("issue_line_id", lineIds);
      
      if (serials) {
        serialsData = serials.filter((s) => 
          s !== null && s !== undefined && typeof s === 'object' && 'issue_line_id' in s && typeof (s as { issue_line_id?: unknown }).issue_line_id === 'number'
        ) as Array<{ issue_line_id: number; item_serials: { serial_id: number; serial_number: string } | { serial_id: number; serial_number: string }[] | null }>;
      }
    }

    const serialsByLineId: Record<number, Array<{ serial_id: number; serial_number: string }>> = {};
    serialsData.forEach((serial) => {
      const itemSerials = Array.isArray(serial.item_serials) ? serial.item_serials : serial.item_serials ? [serial.item_serials] : [];
      if (!serialsByLineId[serial.issue_line_id]) {
        serialsByLineId[serial.issue_line_id] = [];
      }
      itemSerials.forEach((s) => {
        serialsByLineId[serial.issue_line_id].push({
          serial_id: s.serial_id,
          serial_number: s.serial_number,
        });
      });
    });

    const lines = (linesData || []).map((line) => {
      const items = normalizeRelation(line.items);
      return {
        issue_line_id: line.issue_line_id,
        item_id: line.item_id,
        part_number: items?.part_number || "",
        quantity: line.quantity,
        description: items?.description ?? null,
        uom: items?.uom ?? null,
        serials: serialsByLineId[line.issue_line_id] || [],
        igp_numbers: [] as string[]
      };
    });

    // Normalize header data - Supabase returns arrays for relations, we need single objects
    if (!headerData) {
      throw new Error('Issue header data is missing');
    }
    
    const normalizedHeader: IssueData['header'] = {
      issue_id: headerData.issue_id,
      issue_date: headerData.issue_date,
      project_code: headerData.project_code ?? null,
      ogp_number: headerData.ogp_number ?? null,
      dc_number: headerData.dc_number ?? null,
      so_number: headerData.so_number ?? null,
      notes: headerData.notes ?? null,
      projects: normalizeRelation(headerData.projects),
    };
    
    setIssueData({
      header: normalizedHeader,
      lines: lines
    });
  };

  const fetchTempIssueData = async (tempIssueId: number, supabase: SupabaseClient) => {
    const { data: headerData, error: headerError } = await supabase
      .from("temp_issues_headers")
      .select(`
        temp_issue_id,
        issue_time,
        issued_to,
        expected_return_date,
        status,
        notes
      `)
      .eq("temp_issue_id", tempIssueId)
      .single();

    if (headerError) throw headerError;

    const { data: linesData } = await supabase
      .from("temp_issues_lines")
      .select("temp_issue_line_id, part_number, project_code, quantity, returned_quantity")
      .eq("temp_issue_id", tempIssueId)
      .order("temp_issue_line_id", { ascending: true });

    // Safe null check for project code
    const firstLine = linesData && linesData.length > 0 ? linesData[0] : null;
    const projectCode = firstLine?.project_code ?? null;
    let projectName: string | null = null;
    
    if (projectCode !== null && projectCode !== undefined) {
      const { data: projectData } = await supabase
        .from("projects")
        .select("project_name")
        .eq("project_code", projectCode)
        .maybeSingle();
      projectName = projectData?.project_name ?? null;
    }

    // Types defined at module level or used inline below
    
    const partNumbers = Array.from(new Set((linesData || []).map((l) => l.part_number).filter((pn): pn is string => !!pn)));
    const itemDetails: Record<string, { description: string | null; uom: string | null }> = {};
    
    if (partNumbers.length > 0 && projectCode !== null && projectCode !== undefined) {
      const { data: itemsData } = await supabase
        .from("items")
        .select("part_number, description, uom")
        .in("part_number", partNumbers)
        .eq("project_code", projectCode);
      
      (itemsData || []).forEach((item) => {
        if (item?.part_number) {
          itemDetails[item.part_number] = {
            description: item.description ?? null,
            uom: item.uom ?? null,
          };
        }
      });
    }

    const lines = (linesData || []).map((line) => ({
      temp_issue_line_id: line.temp_issue_line_id,
      part_number: line.part_number,
      quantity: line.quantity ?? 0,
      returned_quantity: line.returned_quantity ?? 0,
      description: itemDetails[line.part_number]?.description || null,
      uom: itemDetails[line.part_number]?.uom || null,
    }));

    setTempIssueData({
      header: {
        temp_issue_id: headerData.temp_issue_id,
        issue_time: headerData.issue_time,
        issued_to: headerData.issued_to,
        expected_return_date: headerData.expected_return_date,
        status: headerData.status,
        notes: headerData.notes,
        project_code: projectCode,
        project_name: projectName,
      },
      lines: lines
    });
  };

  const fetchItemData = async (itemId: number, supabase: SupabaseClient) => {
    const { data: itemData, error: itemError } = await supabase
      .from("items")
      .select(`
        id,
        part_number,
        description,
        uom,
        quantity,
        item_group_id,
        project_code,
        item_location,
        item_groups:item_groups!item_group_id (
          name
        ),
        projects:projects!project_code (
          project_name
        )
      `)
      .eq("id", itemId)
      .single();

    if (itemError) throw itemError;

    if (!itemData) {
      throw new Error('Item data is missing');
    }
    
    const itemGroup = normalizeRelation(itemData.item_groups);
    const project = normalizeRelation(itemData.projects);

    const { data: receiptData } = await supabase
      .from("receipt_lines")
      .select(`
        receipt_id,
        quantity,
        receipt_headers:receipt_headers!inner (
          created_at,
          po_number,
          igp_number,
          vendors:vendors (
            vendor_name
          )
        )
      `)
      .eq("item_id", itemId)
      .order("receipt_id", { ascending: false });

    const receipts = (receiptData || []).map((r) => {
      if (!r) return null;
      const header = normalizeRelation(r.receipt_headers);
      const vendor = normalizeRelation(header?.vendors);
      return {
        receipt_id: r.receipt_id,
        receipt_date: header?.created_at ?? "",
        po_number: header?.po_number ?? null,
        igp_number: header?.igp_number ?? null,
        quantity: r.quantity ?? 0,
        vendor_name: vendor?.vendor_name ?? null,
      };
    }).filter((r): r is NonNullable<typeof r> => r !== null);

    const { data: issueData } = await supabase
      .from("issues_lines")
      .select(`
        issue_id,
        quantity,
        issues_headers:issues_headers!inner (
          issue_date,
          ogp_number,
          dc_number,
          projects:projects (
            project_name
          )
        )
      `)
      .eq("item_id", itemId)
      .order("issue_id", { ascending: false });

    const issues = (issueData || []).map((i) => {
      if (!i) return null;
      const header = normalizeRelation(i.issues_headers);
      const project = normalizeRelation(header?.projects);
      return {
        issue_id: i.issue_id,
        issue_date: header?.issue_date ?? "",
        ogp_number: header?.ogp_number ?? null,
        dc_number: header?.dc_number ?? null,
        quantity: i.quantity ?? 0,
        project_name: project?.project_name ?? null,
      };
    }).filter((i): i is NonNullable<typeof i> => i !== null);

    setItemData({
      item: {
        id: itemData.id,
        part_number: itemData.part_number,
        description: itemData.description,
        uom: itemData.uom,
        quantity: itemData.quantity,
        item_group_name: itemGroup?.name || null,
        project_name: project?.project_name || null,
        project_code: itemData.project_code,
        item_location: itemData.item_location,
      },
      receipts,
      issues
    });
  };

  const fetchDailyInOutData = async (startDateStr: string, endDateStr: string, supabase: SupabaseClient) => {
    // Convert dates to start and end of day
    const startDate = new Date(startDateStr);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);

    // Fetch issues for the date range - exclude reversed issues
    const { data: issuesHeaders, error: issuesError } = await supabase
      .from("issues_headers")
      .select(`
        issue_id,
        issue_date,
        ogp_number,
        project_code,
        notes,
        is_reversed,
        projects:projects!project_code (
          project_name
        )
      `)
      .gte("issue_date", startDateStr)
      .lte("issue_date", endDateStr)
      .or("is_reversed.is.null,is_reversed.eq.false")
      .order("issue_date", { ascending: true })
      .order("issue_id", { ascending: true });

    if (issuesError) throw issuesError;

    // Create a map of issue_id to issue_date for later use
    const issueIdToDate: Record<number, string> = {};
    (issuesHeaders || []).forEach(h => {
      issueIdToDate[h.issue_id] = h.issue_date;
    });

    // Fetch issue lines
    const issueIds = (issuesHeaders || []).map(h => h.issue_id);
    let issuesLines: Array<{
      issue_id: number;
      item_id: number;
      quantity: number;
      items?: { part_number: string; description: string } | { part_number: string; description: string }[] | null;
      issues_headers?: {
        issue_date: string;
        ogp_number: string | null;
        project_code: string | null;
        notes: string | null;
        projects?: { project_name: string } | { project_name: string }[] | null;
      } | null;
      }> = [];

    if (issueIds.length > 0) {
      const { data: linesData, error: linesError } = await supabase
        .from("issues_lines")
        .select(`
          issue_id,
          item_id,
          quantity,
          items:items!item_id (
            part_number,
            description,
            item_group_id,
            item_groups:item_groups!item_group_id (
              name
            )
          ),
          issues_headers:issues_headers!inner (
            issue_date,
            ogp_number,
            project_code,
            notes,
            projects:projects!project_code (
              project_name
            )
          )
        `)
        .in("issue_id", issueIds);

      if (linesError) throw linesError;
      issuesLines = (linesData || []) as unknown as Array<{
        issue_id: number;
        item_id: number;
        quantity: number;
        items?: { 
          part_number: string; 
          description: string;
          item_group_id: number | null;
          item_groups?: { name: string } | { name: string }[] | null;
        } | { 
          part_number: string; 
          description: string;
          item_group_id: number | null;
          item_groups?: { name: string } | { name: string }[] | null;
        }[] | null;
        issues_headers?: {
          issue_date: string;
          ogp_number: string | null;
          project_code: string | null;
          notes: string | null;
          projects?: { project_name: string } | { project_name: string }[] | null;
        } | null;
      }>;
    }

    // Fetch receipts for the date range (using created_at timestamp)
    // Exclude TRANSFER receipts and reversed receipts
    const { data: receiptsHeaders, error: receiptsError } = await supabase
      .from("receipt_headers")
      .select(`
        receipt_id,
        created_at,
        igp_number,
        project_code,
        po_type,
        reversed,
        projects:projects!project_code (
          project_name
        )
      `)
      .gte("created_at", startDate.toISOString())
      .lte("created_at", endDate.toISOString())
      .neq("po_type", "TRANSFER")
      .or("reversed.is.null,reversed.eq.false")
      .order("created_at", { ascending: true })
      .order("receipt_id", { ascending: true });

    if (receiptsError) throw receiptsError;

    // Create a map of receipt_id to created_at for later use
    const receiptIdToDate: Record<number, string> = {};
    (receiptsHeaders || []).forEach(r => {
      receiptIdToDate[r.receipt_id] = r.created_at;
    });

    // Fetch receipt lines
    const receiptIds = (receiptsHeaders || []).map(r => r.receipt_id);
    let receiptsLines: Array<{
      receipt_id: number;
      item_id: number;
      quantity: number;
      items?: { part_number: string; description: string } | { part_number: string; description: string }[] | null;
      receipt_headers?: {
        created_at: string;
        igp_number: string | null;
        project_code: string | null;
        projects?: { project_name: string } | { project_name: string }[] | null;
      } | null;
    }> = [];

    if (receiptIds.length > 0) {
      const { data: linesData, error: linesError } = await supabase
        .from("receipt_lines")
        .select(`
          receipt_id,
          item_id,
          quantity,
          items:items!item_id (
            part_number,
            description,
            item_group_id,
            item_groups:item_groups!item_group_id (
              name
            )
          ),
          receipt_headers:receipt_headers!inner (
            created_at,
            igp_number,
            project_code,
            projects:projects!project_code (
              project_name
            )
          )
        `)
        .in("receipt_id", receiptIds);

      if (linesError) throw linesError;
      receiptsLines = (linesData || []) as unknown as Array<{
        receipt_id: number;
        item_id: number;
        quantity: number;
        items?: { 
          part_number: string; 
          description: string;
          item_group_id: number | null;
          item_groups?: { name: string } | { name: string }[] | null;
        } | { 
          part_number: string; 
          description: string;
          item_group_id: number | null;
          item_groups?: { name: string } | { name: string }[] | null;
        }[] | null;
        receipt_headers?: {
          created_at: string;
          igp_number: string | null;
          project_code: string | null;
          projects?: { project_name: string } | { project_name: string }[] | null;
        } | null;
      }>;
    }

    // Map issues data
    // Note: We show ALL issues including those for items that were transferred between projects.
    // Items transferred from WH6 to another project and then issued should appear in the report.
    // TRANSFER receipts are already excluded from the inward section above.
    // We only exclude issues that are internal transfers FROM WH6 (indicated by specific note pattern).
    const issues = issuesLines
      .map((line) => {
        const header = normalizeRelation(line.issues_headers) as {
          issue_date: string;
          ogp_number: string | null;
          project_code: string | null;
          notes: string | null;
          projects?: { project_name: string } | { project_name: string }[] | null;
        } | null;
        const project = normalizeRelation(header?.projects);
        const item = normalizeRelation(line.items) as { 
          part_number: string; 
          description: string;
          item_group_id: number | null;
          item_groups?: { name: string } | { name: string }[] | null;
        } | null;
        const partNumber = item?.part_number || "";
        const description = item?.description?.trim() || null;
        return {
          issue_id: line.issue_id,
          issue_date: header?.issue_date || issueIdToDate[line.issue_id] || "",
          ogp_number: header?.ogp_number ?? null,
          part_number: partNumber,
          description: description,
          project_name: project?.project_name ?? null,
          project_code: header?.project_code ?? null,
          quantity: line.quantity,
          notes: header?.notes ?? null,
        };
      })
      .filter((issue) => {
        // Exclude issues without OGP number
        if (!issue.ogp_number) {
          return false;
        }
        // Exclude issues from WH6 project
        if (issue.project_name === "WH6") {
          return false;
        }
        // Exclude internal transfer issues between projects (these are inter-project transfers, not external issues)
        // Transfer notes follow the pattern: "Transfer from Project X (ProjectName)"
        if (issue.notes && issue.notes.startsWith("Transfer from Project")) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Sort by date first, then by issue_id
        if (a.issue_date !== b.issue_date) {
          return a.issue_date.localeCompare(b.issue_date);
        }
        return a.issue_id - b.issue_id;
      });

    // Map receipts data
    const receipts = receiptsLines.map((line) => {
      const header = normalizeRelation(line.receipt_headers) as {
        created_at: string;
        igp_number: string | null;
        project_code: string | null;
        projects?: { project_name: string } | { project_name: string }[] | null;
      } | null;
      const project = normalizeRelation(header?.projects);
      const item = normalizeRelation(line.items) as { 
        part_number: string; 
        description: string;
        item_group_id: number | null;
        item_groups?: { name: string } | { name: string }[] | null;
      } | null;
      const partNumber = item?.part_number || "";
      const description = item?.description?.trim() || null;
      return {
        receipt_id: line.receipt_id,
        receipt_date: header?.created_at || receiptIdToDate[line.receipt_id] || "",
        igp_number: header?.igp_number ?? null,
        part_number: partNumber,
        description: description,
        project_name: project?.project_name ?? null,
        quantity: line.quantity,
      };
    })
    .filter((receipt) => {
      // Exclude receipts without IGP number
      if (!receipt.igp_number) {
        return false;
      }
      // Exclude receipts from WH6 project
      if (receipt.project_name === "WH6") {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      // Sort by date first, then by receipt_id
      if (a.receipt_date !== b.receipt_date) {
        return a.receipt_date.localeCompare(b.receipt_date);
      }
      return a.receipt_id - b.receipt_id;
    });

    setDailyInOutData({
      startDate: startDateStr,
      endDate: endDateStr,
      issues,
      receipts,
    });
  };

  const fetchItemGroupSummaryData = async (supabase: SupabaseClient) => {
    // Fetch all items with their item groups
    const { data: itemsData, error: itemsError } = await supabase
      .from("items")
      .select(`
        part_number,
        description,
        quantity,
        item_group_id,
        item_groups:item_groups!item_group_id (
          name
        )
      `)
      .order("part_number", { ascending: true });

    if (itemsError) throw itemsError;

    // Group by item_group_id and part_number, sum quantities
    const summaryMap = new Map<string, {
      item_group_id: number | null;
      item_group_name: string | null;
      part_number: string;
      description: string | null;
      total_quantity: number;
    }>();

    (itemsData || []).forEach((item) => {
      const itemGroup = normalizeRelation(item.item_groups);
      const partNumber = item.part_number || "";
      const description = item.description?.trim() || null;
      const quantity = item.quantity || 0;
      const itemGroupId = item.item_group_id ?? null;
      const itemGroupName = itemGroup?.name ?? null;

      // Key: item_group_id_part_number
      const key = `${itemGroupId ?? 'null'}_${partNumber}`;
      const existing = summaryMap.get(key);
      
      if (existing) {
        existing.total_quantity += quantity;
      } else {
        summaryMap.set(key, {
          item_group_id: itemGroupId,
          item_group_name: itemGroupName,
          part_number: partNumber,
          description: description,
          total_quantity: quantity,
        });
      }
    });

    // Convert map to array and sort by item_group_name, then part_number
    const summary = Array.from(summaryMap.values()).sort((a, b) => {
      const groupA = a.item_group_name || '';
      const groupB = b.item_group_name || '';
      if (groupA !== groupB) {
        if (!a.item_group_name && b.item_group_name) return 1;
        if (a.item_group_name && !b.item_group_name) return -1;
        return groupA.localeCompare(groupB);
      }
      return a.part_number.localeCompare(b.part_number);
    });

    setItemGroupSummaryData({ summary });
  };

  const fetchPersonItemsReportData = async (personName: string, supabase: SupabaseClient) => {
    // Fetch all temp issues for this person
    const { data: headers, error: headersError } = await supabase
      .from("temp_issues_headers")
      .select("temp_issue_id, issue_time, issued_to, status")
      .ilike("issued_to", `%${personName}%`)
      .order("issue_time", { ascending: false });

    if (headersError) throw headersError;
    if (!headers || headers.length === 0) {
      throw new Error("No temporary issues found for this person");
    }

    const tempIssueIds = headers.map((h: { temp_issue_id: number }) => h.temp_issue_id);

    // Fetch all lines for these issues
    const { data: linesData, error: linesError } = await supabase
      .from("temp_issues_lines")
      .select("temp_issue_line_id, temp_issue_id, part_number, project_code, quantity, returned_quantity")
      .in("temp_issue_id", tempIssueIds)
      .order("part_number", { ascending: true });

    if (linesError) throw linesError;

    const typedLines = (linesData || []) as Array<{
      temp_issue_line_id: number;
      temp_issue_id: number;
      part_number: string;
      project_code: number;
      quantity: number;
      returned_quantity: number;
    }>;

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

    // Fetch item details and project names
    const partNumbers = [...new Set(typedLines.map((l) => l.part_number))];
    const projectCodes = [...new Set(typedLines.map((l) => l.project_code))];

    const itemDetails: Record<string, { description: string | null; uom: string | null }> = {};
    if (partNumbers.length > 0) {
      const { data: itemsData } = await supabase
        .from("items")
        .select("part_number, description, uom")
        .in("part_number", partNumbers);

      (itemsData || []).forEach((item: { part_number: string; description: string | null; uom: string | null }) => {
        if (!itemDetails[item.part_number]) {
          itemDetails[item.part_number] = { description: item.description, uom: item.uom };
        }
      });
    }

    const projectNames: Record<number, string> = {};
    if (projectCodes.length > 0) {
      const { data: projData } = await supabase
        .from("projects")
        .select("project_code, project_name")
        .in("project_code", projectCodes);

      (projData || []).forEach((p: { project_code: number; project_name: string | null }) => {
        if (p.project_name) projectNames[p.project_code] = p.project_name;
      });
    }

    // Build header lookup
    const headerMap = new Map(
      headers.map((h: { temp_issue_id: number; issue_time: string; status: string | null }) => [h.temp_issue_id, h])
    );

    // Aggregate items by part_number + project_code
    const itemMap = new Map<string, PersonItemsReportData["items"][0]>();

    for (const line of typedLines) {
      const key = `${line.part_number}__${line.project_code}`;
      const existing = itemMap.get(key);
      const header = headerMap.get(line.temp_issue_id);
      const lineSerials = serialsByLine[line.temp_issue_line_id] || [];

      const issueEntry = {
        temp_issue_id: line.temp_issue_id,
        issue_time: header?.issue_time || "",
        quantity: line.quantity,
        returned_quantity: line.returned_quantity ?? 0,
        status: header?.status || null,
      };

      if (existing) {
        existing.total_issued += line.quantity;
        existing.total_returned += line.returned_quantity ?? 0;
        existing.pending = existing.total_issued - existing.total_returned;
        existing.serials.push(...lineSerials);
        existing.issues.push(issueEntry);
      } else {
        itemMap.set(key, {
          part_number: line.part_number,
          description: itemDetails[line.part_number]?.description || null,
          uom: itemDetails[line.part_number]?.uom || null,
          project_name: projectNames[line.project_code] || String(line.project_code),
          total_issued: line.quantity,
          total_returned: line.returned_quantity ?? 0,
          pending: line.quantity - (line.returned_quantity ?? 0),
          serials: [...lineSerials],
          issues: [issueEntry],
        });
      }
    }

    const items = Array.from(itemMap.values()).sort((a, b) =>
      a.part_number.localeCompare(b.part_number)
    );

    const totalIssued = items.reduce((s, i) => s + i.total_issued, 0);
    const totalReturned = items.reduce((s, i) => s + i.total_returned, 0);

    setPersonItemsReportData({
      personName: headers[0]?.issued_to || personName,
      items,
      summary: {
        total_issues: headers.length,
        total_items: items.length,
        total_issued: totalIssued,
        total_returned: totalReturned,
        total_pending: totalIssued - totalReturned,
      },
    });
  };

  const fetchPendingReturnsData = async (supabase: SupabaseClient) => {
    // Fetch all non-returned temp issue headers
    const { data: headers, error: headersErr } = await supabase
      .from("temp_issues_headers")
      .select("temp_issue_id, issue_time, issued_to, expected_return_date, status")
      .neq("status", "RETURNED")
      .order("issued_to", { ascending: true });

    if (headersErr) throw headersErr;
    if (!headers || headers.length === 0) {
      throw new Error("No pending returns found — all items have been returned");
    }

    const tempIssueIds = headers.map((h: { temp_issue_id: number }) => h.temp_issue_id);

    // Fetch lines with pending quantities
    const { data: linesData, error: linesErr } = await supabase
      .from("temp_issues_lines")
      .select("temp_issue_line_id, temp_issue_id, part_number, project_code, quantity, returned_quantity")
      .in("temp_issue_id", tempIssueIds);

    if (linesErr) throw linesErr;

    const typedLines = (linesData || []) as Array<{
      temp_issue_line_id: number;
      temp_issue_id: number;
      part_number: string;
      project_code: number;
      quantity: number;
      returned_quantity: number;
    }>;

    // Only keep lines with pending returns
    const pendingLines = typedLines.filter((l) => (l.quantity - (l.returned_quantity ?? 0)) > 0);

    if (pendingLines.length === 0) {
      throw new Error("No pending returns found — all items have been returned");
    }

    // Fetch serials
    const lineIds = pendingLines.map((l) => l.temp_issue_line_id);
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

    // Fetch item details
    const partNumbers = [...new Set(pendingLines.map((l) => l.part_number))];
    const itemDetails: Record<string, { description: string | null; uom: string | null }> = {};
    if (partNumbers.length > 0) {
      const { data: itemsData } = await supabase
        .from("items")
        .select("part_number, description, uom")
        .in("part_number", partNumbers);

      (itemsData || []).forEach((item: { part_number: string; description: string | null; uom: string | null }) => {
        if (!itemDetails[item.part_number]) {
          itemDetails[item.part_number] = { description: item.description, uom: item.uom };
        }
      });
    }

    // Fetch project names
    const projectCodes = [...new Set(pendingLines.map((l) => l.project_code))];
    const projectNames: Record<number, string> = {};
    if (projectCodes.length > 0) {
      const { data: projData } = await supabase
        .from("projects")
        .select("project_code, project_name")
        .in("project_code", projectCodes);

      (projData || []).forEach((p: { project_code: number; project_name: string | null }) => {
        if (p.project_name) projectNames[p.project_code] = p.project_name;
      });
    }

    // Build header lookup
    const headerMap = new Map(
      headers.map((h: { temp_issue_id: number; issue_time: string; issued_to: string | null; expected_return_date: string | null; status: string | null }) => [h.temp_issue_id, h])
    );

    const now = new Date();

    // Group by person
    const personMap = new Map<string, PendingReturnsData["persons"][0]>();
    let totalOverdue = 0;

    for (const line of pendingLines) {
      const header = headerMap.get(line.temp_issue_id);
      const personName = header?.issued_to || "Unknown";
      const pending = line.quantity - (line.returned_quantity ?? 0);
      const expectedReturn = header?.expected_return_date ? new Date(header.expected_return_date) : null;
      const isOverdue = !!(expectedReturn && expectedReturn < now);

      if (isOverdue) totalOverdue++;

      const itemEntry = {
        part_number: line.part_number,
        description: itemDetails[line.part_number]?.description || null,
        uom: itemDetails[line.part_number]?.uom || null,
        project_name: projectNames[line.project_code] || String(line.project_code),
        total_issued: line.quantity,
        total_returned: line.returned_quantity ?? 0,
        pending,
        temp_issue_id: line.temp_issue_id,
        issue_time: header?.issue_time || "",
        expected_return_date: header?.expected_return_date || null,
        is_overdue: isOverdue,
        serials: serialsByLine[line.temp_issue_line_id] || [],
      };

      const existing = personMap.get(personName);
      if (existing) {
        existing.items.push(itemEntry);
        existing.total_pending += pending;
      } else {
        personMap.set(personName, {
          issued_to: personName,
          items: [itemEntry],
          total_pending: pending,
        });
      }
    }

    // Sort persons alphabetically, overdue items first within each person
    const persons = Array.from(personMap.values())
      .sort((a, b) => a.issued_to.localeCompare(b.issued_to))
      .map((p) => ({
        ...p,
        items: p.items.sort((a, b) => {
          if (a.is_overdue && !b.is_overdue) return -1;
          if (!a.is_overdue && b.is_overdue) return 1;
          return a.part_number.localeCompare(b.part_number);
        }),
      }));

    const totalItems = persons.reduce((s, p) => s + p.items.length, 0);
    const totalPendingQty = persons.reduce((s, p) => s + p.total_pending, 0);

    setPendingReturnsData({
      persons,
      summary: {
        total_persons: persons.length,
        total_items: totalItems,
        total_pending_qty: totalPendingQty,
        total_overdue_items: totalOverdue,
      },
    });
  };

  const fetchItemPendingReportData = async (supabase: SupabaseClient) => {
    const { data: headers, error: headersErr } = await supabase
      .from("temp_issues_headers")
      .select("temp_issue_id, issue_time, issued_to, expected_return_date, status")
      .neq("status", "RETURNED")
      .order("issued_to", { ascending: true });

    if (headersErr) throw headersErr;
    if (!headers || headers.length === 0) {
      throw new Error("No pending returns found — all items have been returned");
    }

    const tempIssueIds = headers.map((h: { temp_issue_id: number }) => h.temp_issue_id);

    const { data: linesData, error: linesErr } = await supabase
      .from("temp_issues_lines")
      .select("temp_issue_line_id, temp_issue_id, part_number, project_code, quantity, returned_quantity")
      .in("temp_issue_id", tempIssueIds);

    if (linesErr) throw linesErr;

    const typedLines = (linesData || []) as Array<{
      temp_issue_line_id: number;
      temp_issue_id: number;
      part_number: string;
      project_code: number;
      quantity: number;
      returned_quantity: number;
    }>;

    const pendingLines = typedLines.filter((l) => (l.quantity - (l.returned_quantity ?? 0)) > 0);

    if (pendingLines.length === 0) {
      throw new Error("No pending returns found — all items have been returned");
    }

    // Fetch serials
    const lineIds = pendingLines.map((l) => l.temp_issue_line_id);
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

    // Fetch item details
    const partNumbers = [...new Set(pendingLines.map((l) => l.part_number))];
    const itemDetails: Record<string, { description: string | null; uom: string | null }> = {};
    if (partNumbers.length > 0) {
      const { data: itemsData } = await supabase
        .from("items")
        .select("part_number, description, uom")
        .in("part_number", partNumbers);

      (itemsData || []).forEach((item: { part_number: string; description: string | null; uom: string | null }) => {
        if (!itemDetails[item.part_number]) {
          itemDetails[item.part_number] = { description: item.description, uom: item.uom };
        }
      });
    }

    // Fetch project names
    const projectCodes = [...new Set(pendingLines.map((l) => l.project_code))];
    const projectNames: Record<number, string> = {};
    if (projectCodes.length > 0) {
      const { data: projData } = await supabase
        .from("projects")
        .select("project_code, project_name")
        .in("project_code", projectCodes);

      (projData || []).forEach((p: { project_code: number; project_name: string | null }) => {
        if (p.project_name) projectNames[p.project_code] = p.project_name;
      });
    }

    const headerMap = new Map(
      headers.map((h: { temp_issue_id: number; issue_time: string; issued_to: string | null; expected_return_date: string | null; status: string | null }) => [h.temp_issue_id, h])
    );

    const now = new Date();

    // Group by part_number + project_code
    const itemMap = new Map<string, ItemPendingReportData["items"][0]>();
    let totalOverdue = 0;
    const allHolders = new Set<string>();

    for (const line of pendingLines) {
      const header = headerMap.get(line.temp_issue_id);
      const issuedTo = header?.issued_to || "Unknown";
      const pending = line.quantity - (line.returned_quantity ?? 0);
      const expectedReturn = header?.expected_return_date ? new Date(header.expected_return_date) : null;
      const isOverdue = !!(expectedReturn && expectedReturn < now);
      if (isOverdue) totalOverdue++;
      allHolders.add(issuedTo);

      const key = `${line.part_number}__${line.project_code}`;
      const holderEntry = {
        issued_to: issuedTo,
        temp_issue_id: line.temp_issue_id,
        issue_time: header?.issue_time || "",
        expected_return_date: header?.expected_return_date || null,
        quantity: line.quantity,
        returned_quantity: line.returned_quantity ?? 0,
        pending,
        is_overdue: isOverdue,
        serials: serialsByLine[line.temp_issue_line_id] || [],
      };

      const existing = itemMap.get(key);
      if (existing) {
        existing.total_issued += line.quantity;
        existing.total_returned += line.returned_quantity ?? 0;
        existing.total_pending += pending;
        existing.holders.push(holderEntry);
      } else {
        itemMap.set(key, {
          part_number: line.part_number,
          description: itemDetails[line.part_number]?.description || null,
          uom: itemDetails[line.part_number]?.uom || null,
          project_name: projectNames[line.project_code] || String(line.project_code),
          total_issued: line.quantity,
          total_returned: line.returned_quantity ?? 0,
          total_pending: pending,
          holders: [holderEntry],
        });
      }
    }

    const items = Array.from(itemMap.values())
      .sort((a, b) => a.part_number.localeCompare(b.part_number))
      .map((item) => ({
        ...item,
        holders: item.holders.sort((a, b) => {
          if (a.is_overdue && !b.is_overdue) return -1;
          if (!a.is_overdue && b.is_overdue) return 1;
          return a.issued_to.localeCompare(b.issued_to);
        }),
      }));

    const totalPendingQty = items.reduce((s, i) => s + i.total_pending, 0);

    setItemPendingReportData({
      items,
      summary: {
        total_unique_items: items.length,
        total_pending_qty: totalPendingQty,
        total_holders: allHolders.size,
        total_overdue: totalOverdue,
      },
    });
  };

  const fetchVendorData = async (vendorId: number, supabase: SupabaseClient) => {
    const { data: vendorData, error: vendorError } = await supabase
      .from("vendors")
      .select("vendor_id, vendor_name")
      .eq("vendor_id", vendorId)
      .single();

    if (vendorError) throw vendorError;

    const { data: receipts } = await supabase
      .from("receipt_headers")
      .select("receipt_id, igp_number, po_number")
      .eq("vendor_id", vendorId)
      .order("created_at", { ascending: false });

    if (!vendorData) {
      throw new Error('Vendor data is missing');
    }

    const receiptIds = (receipts || []).map((r) => r?.receipt_id).filter((id): id is number => id !== undefined);
    const receiptIdToIgp: Record<number, string | null> = Object.fromEntries(
      (receipts || []).map((r) => [r.receipt_id, r.igp_number ?? null])
    );
    const receiptIdToPo: Record<number, string | null> = Object.fromEntries(
      (receipts || []).map((r) => [r.receipt_id, r.po_number ?? null])
    );

    const { data: receiptLines } = await supabase
      .from("receipt_lines")
      .select("receipt_line_id, receipt_id, item_id, quantity")
      .in("receipt_id", receiptIds)
      .order("receipt_id", { ascending: false });

    const itemIds = Array.from(new Set((receiptLines || []).map((rl) => rl?.item_id).filter((id): id is number => id !== undefined)));
    
    const { data: items } = await supabase
      .from("items")
      .select("id, part_number, description")
      .in("id", itemIds);

    const itemIdToData: Record<number, { part_number: string; description: string }> = Object.fromEntries(
      (items || []).map((item) => {
        if (!item?.id || !item.part_number || !item.description) return null;
        return [item.id, { part_number: item.part_number, description: item.description }];
      }).filter((entry): entry is [number, { part_number: string; description: string }] => entry !== null)
    );

    const vendorItems = (receiptLines || [])
      .map((rl) => {
        if (!rl?.item_id) return null;
        const itemData = itemIdToData[rl.item_id];
        if (!itemData) return null;
        return {
          receipt_line_id: rl.receipt_line_id,
          part_number: itemData.part_number,
          description: itemData.description,
          quantity: rl.quantity ?? 0,
          po_number: receiptIdToPo[rl.receipt_id] ?? null,
          igp_number: receiptIdToIgp[rl.receipt_id] ?? null,
        };
      })
      .filter((item): item is VendorData['items'][0] => item !== null);

    setVendorData({
      vendor: vendorData,
      items: vendorItems
    });
  };

  const handlePrint = () => {
    try {
      if (documentType === "receipt" && receiptData) {
        printReceiptWithCustomData(receiptData);
      } else if (documentType === "issue" && issueData) {
        printIssueWithCustomData(issueData);
      } else if (documentType === "temp_issue" && tempIssueData) {
        printTempIssueWithCustomData(tempIssueData);
      } else if (documentType === "item" && itemData) {
        printItemWithCustomData(itemData);
      } else if (documentType === "vendor" && vendorData) {
        printVendorWithCustomData(vendorData);
      } else if (documentType === "daily_in_out" && dailyInOutData) {
        printDailyInOutWithCustomData(dailyInOutData, dailyInOutPrintMode);
      } else if (documentType === "item_group_summary" && itemGroupSummaryData) {
        printItemGroupSummaryWithCustomData(itemGroupSummaryData);
      } else if (documentType === "person_items_report" && personItemsReportData) {
        printPersonItemsReportWithCustomData(personItemsReportData);
      } else if (documentType === "pending_returns" && pendingReturnsData) {
        printPendingReturnsWithCustomData(pendingReturnsData);
      } else if (documentType === "item_pending_report" && itemPendingReportData) {
        printItemPendingReportWithCustomData(itemPendingReportData);
      } else {
        toast.error("No data loaded. Please fetch a record first.");
      }
    } catch (error) {
      console.error("Print error:", error);
      toast.error("Failed to print: " + (error instanceof Error ? error.message : "Unknown error"));
    }
  };

  // Wrapper functions that use custom data instead of fetching
  const printReceiptWithCustomData = (data: ReceiptData) => {
    const printHTML = generateReceiptHTML(data);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  const printIssueWithCustomData = (data: IssueData) => {
    const printHTML = generateIssueHTML(data);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  const printTempIssueWithCustomData = (data: TempIssueData) => {
    const printHTML = generateTempIssueHTML(data);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  const printItemWithCustomData = (data: ItemData) => {
    const printHTML = generateItemHTML(data);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  const printVendorWithCustomData = (data: VendorData) => {
    const printHTML = generateVendorHTML(data);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  const printDailyInOutWithCustomData = (data: DailyInOutData, mode: DailyInOutPrintMode) => {
    const printHTML = generateDailyInOutHTML(data, mode);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  const printItemGroupSummaryWithCustomData = (data: ItemGroupSummaryData) => {
    const printHTML = generateItemGroupSummaryHTML(data);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  const printPersonItemsReportWithCustomData = (data: PersonItemsReportData) => {
    const printHTML = generatePersonItemsReportHTML(data);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  const printPendingReturnsWithCustomData = (data: PendingReturnsData) => {
    const printHTML = generatePendingReturnsHTML(data);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  const printItemPendingReportWithCustomData = (data: ItemPendingReportData) => {
    const printHTML = generateItemPendingReportHTML(data);
    openPrintWindow(printHTML, (error) => {
      toast.error(error);
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Document Editor</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Document Type Selection */}
        <div className="space-y-4">
          <div>
            <Label>Document Type</Label>
            <Select value={documentType} onValueChange={(value) => setDocumentType(value as DocumentType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="receipt">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Receipt
                  </div>
                </SelectItem>
                <SelectItem value="issue">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Issue (Delivery Challan)
                  </div>
                </SelectItem>
                <SelectItem value="temp_issue">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Temporary Issue
                  </div>
                </SelectItem>
                <SelectItem value="item">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    Item Details
                  </div>
                </SelectItem>
                <SelectItem value="vendor">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Vendor Items
                  </div>
                </SelectItem>
                <SelectItem value="daily_in_out">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Daily In/Out Report
                  </div>
                </SelectItem>
                <SelectItem value="item_group_summary">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4" />
                    Item Group Summary
                  </div>
                </SelectItem>
                <SelectItem value="person_items_report">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Person Items Report
                  </div>
                </SelectItem>
                <SelectItem value="pending_returns">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    Pending Returns (by Person)
                  </div>
                </SelectItem>
                <SelectItem value="item_pending_report">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    Pending Returns (by Item)
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Record Selection or Date Selection */}
          {documentType === "daily_in_out" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label>Start Date</Label>
                  <Input
                    type="date"
                    value={selectedStartDate}
                    onChange={(e) => setSelectedStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <Label>End Date</Label>
                  <Input
                    type="date"
                    value={selectedEndDate}
                    onChange={(e) => setSelectedEndDate(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <Button onClick={fetchRecord} disabled={loading || !selectedStartDate || !selectedEndDate} className="w-full">
                    {loading ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        Loading...
                      </>
                    ) : (
                      <>
                        <Search className="h-4 w-4 mr-2" />
                        Fetch Data
                      </>
                    )}
                  </Button>
                </div>
              </div>
              {/* Quick date presets */}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const today = new Date().toISOString().split('T')[0];
                    setSelectedStartDate(today);
                    setSelectedEndDate(today);
                  }}
                >
                  Today
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const today = new Date();
                    const yesterday = new Date(today);
                    yesterday.setDate(yesterday.getDate() - 1);
                    const yesterdayStr = yesterday.toISOString().split('T')[0];
                    setSelectedStartDate(yesterdayStr);
                    setSelectedEndDate(yesterdayStr);
                  }}
                >
                  Yesterday
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const today = new Date();
                    const weekAgo = new Date(today);
                    weekAgo.setDate(weekAgo.getDate() - 7);
                    setSelectedStartDate(weekAgo.toISOString().split('T')[0]);
                    setSelectedEndDate(today.toISOString().split('T')[0]);
                  }}
                >
                  Last 7 Days
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const today = new Date();
                    const monthAgo = new Date(today);
                    monthAgo.setDate(monthAgo.getDate() - 30);
                    setSelectedStartDate(monthAgo.toISOString().split('T')[0]);
                    setSelectedEndDate(today.toISOString().split('T')[0]);
                  }}
                >
                  Last 30 Days
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const today = new Date();
                    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
                    setSelectedStartDate(firstDay.toISOString().split('T')[0]);
                    setSelectedEndDate(today.toISOString().split('T')[0]);
                  }}
                >
                  This Month
                </Button>
              </div>
            </div>
          ) : documentType === "item_group_summary" ? (
            <div className="flex items-end">
              <Button onClick={fetchRecord} disabled={loading}>
                {loading ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4 mr-2" />
                    Fetch All Items
                  </>
                )}
              </Button>
            </div>
          ) : documentType === "item_pending_report" ? (
            <div className="flex items-end">
              <Button onClick={fetchRecord} disabled={loading}>
                {loading ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4 mr-2" />
                    Fetch Item-wise Pending
                  </>
                )}
              </Button>
            </div>
          ) : documentType === "pending_returns" ? (
            <div className="flex items-end">
              <Button onClick={fetchRecord} disabled={loading}>
                {loading ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4 mr-2" />
                    Fetch Pending Returns
                  </>
                )}
              </Button>
            </div>
          ) : documentType === "person_items_report" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>Person (Issued To)</Label>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Select value={selectedPersonName} onValueChange={setSelectedPersonName}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a person..." />
                        </SelectTrigger>
                        <SelectContent>
                          {personOptions.map((name) => (
                            <SelectItem key={name} value={name}>
                              {name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
                <div className="flex items-end">
                  <Button onClick={fetchRecord} disabled={loading || !selectedPersonName.trim()} className="w-full">
                    {loading ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        Loading...
                      </>
                    ) : (
                      <>
                        <Search className="h-4 w-4 mr-2" />
                        Fetch Report
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <div className="flex-1">
                <Label>Load Existing Record</Label>
                <Select value={recordId} onValueChange={setRecordId}>
                  <SelectTrigger>
                    <SelectValue placeholder={`Select ${documentType === "receipt" ? "Receipt ID" : documentType === "issue" ? "Issue ID" : documentType === "temp_issue" ? "Temp Issue ID" : documentType === "item" ? "Item" : "Vendor"}`} />
                  </SelectTrigger>
                <SelectContent>
                  {documentType === "receipt" && receiptOptions.map((opt) => (
                    <SelectItem key={opt.receipt_id} value={String(opt.receipt_id)}>
                      Receipt #{opt.receipt_id} {opt.igp_number ? `- ${opt.igp_number}` : ""}
                    </SelectItem>
                  ))}
                  {documentType === "issue" && issueOptions.map((opt) => (
                    <SelectItem key={opt.issue_id} value={String(opt.issue_id)}>
                      Issue #{opt.issue_id} {opt.ogp_number ? `- ${opt.ogp_number}` : ""}
                    </SelectItem>
                  ))}
                  {documentType === "temp_issue" && tempIssueOptions.map((opt) => (
                    <SelectItem key={opt.temp_issue_id} value={String(opt.temp_issue_id)}>
                      Temp Issue #{opt.temp_issue_id}
                    </SelectItem>
                  ))}
                  {documentType === "item" && itemOptions.map((opt) => (
                    <SelectItem key={opt.id} value={String(opt.id)}>
                      {opt.part_number}
                    </SelectItem>
                  ))}
                  {documentType === "vendor" && vendorOptions.map((opt) => (
                    <SelectItem key={opt.vendor_id} value={String(opt.vendor_id)}>
                      {opt.vendor_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button onClick={fetchRecord} disabled={loading || !recordId}>
                {loading ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4 mr-2" />
                    Fetch
                  </>
                )}
              </Button>
            </div>
          </div>
          )}
        </div>

        {/* Editor Content */}
        {dataLoaded && (
          <Tabs defaultValue="editor" className="w-full">
            <TabsList>
              <TabsTrigger value="editor">Editor</TabsTrigger>
              <TabsTrigger value="preview">Preview</TabsTrigger>
            </TabsList>

            <TabsContent value="editor" className="space-y-4 mt-4">
              {documentType === "receipt" && receiptData && (
                <ReceiptEditor data={receiptData} onChange={setReceiptData} />
              )}
              {documentType === "issue" && issueData && (
                <IssueEditor data={issueData} onChange={setIssueData} />
              )}
              {documentType === "temp_issue" && tempIssueData && (
                <TempIssueEditor data={tempIssueData} onChange={setTempIssueData} />
              )}
              {documentType === "item" && itemData && (
                <ItemEditor data={itemData} onChange={setItemData} />
              )}
              {documentType === "vendor" && vendorData && (
                <VendorEditor data={vendorData} onChange={setVendorData} />
              )}
              {documentType === "daily_in_out" && dailyInOutData && (
                <DailyInOutEditor 
                  data={dailyInOutData} 
                  onChange={setDailyInOutData} 
                  printMode={dailyInOutPrintMode}
                  onPrintModeChange={setDailyInOutPrintMode}
                />
              )}
              {documentType === "item_group_summary" && itemGroupSummaryData && (
                <ItemGroupSummaryEditor data={itemGroupSummaryData} onChange={setItemGroupSummaryData} />
              )}
              {documentType === "person_items_report" && personItemsReportData && (
                <PersonItemsReportEditor data={personItemsReportData} />
              )}
              {documentType === "pending_returns" && pendingReturnsData && (
                <PendingReturnsEditor data={pendingReturnsData} />
              )}
              {documentType === "item_pending_report" && itemPendingReportData && (
                <ItemPendingReportEditor data={itemPendingReportData} />
              )}
            </TabsContent>

            <TabsContent value="preview" className="mt-4">
              <div className="border rounded-lg p-4 bg-muted/50">
                <p className="text-sm text-muted-foreground mb-4">
                  Click Print to see the preview in a new window
                </p>
                <Button onClick={handlePrint}>
                  <Printer className="h-4 w-4 mr-2" />
                  Print Preview
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        )}

        {/* Print Button */}
        {dataLoaded && (
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={() => {
              setDataLoaded(false);
              setRecordId("");
            }}>
              Clear
            </Button>
            <Button onClick={handlePrint}>
              <Printer className="h-4 w-4 mr-2" />
              Print
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Editor components for each document type
function ReceiptEditor({ data, onChange }: { data: ReceiptData; onChange: (data: ReceiptData) => void }) {
  // Auto-enable serials if any line has serials with values
  const initialSerialsEnabled = data.lines.reduce((acc, line, idx) => {
    const hasSerials = line.serials && line.serials.some(s => s.serial_number && s.serial_number.trim());
    if (hasSerials) acc[idx] = true;
    return acc;
  }, {} as Record<number, boolean>);
  
  const [hasSerialsEnabled, setHasSerialsEnabled] = useState<Record<number, boolean>>(initialSerialsEnabled);
  
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Receipt ID</Label>
          <Input
            value={data.header.receipt_id}
            onChange={(e) => onChange({ ...data, header: { ...data.header, receipt_id: Number(e.target.value) } })}
            type="number"
          />
        </div>
        <div>
          <Label>Date</Label>
          <Input
            type="datetime-local"
            value={data.header.created_at ? new Date(data.header.created_at).toISOString().slice(0, 16) : ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, created_at: new Date(e.target.value).toISOString() } })}
          />
        </div>
        <div>
          <Label>PO Number</Label>
          <Input
            value={data.header.po_number || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, po_number: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>PO Type</Label>
          <Input
            value={data.header.po_type || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, po_type: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>IGP Number</Label>
          <Input
            value={data.header.igp_number || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, igp_number: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>SO Number</Label>
          <Input
            value={data.header.so_number || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, so_number: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>Vendor ID</Label>
          <Input
            value={data.header.vendor_id || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, vendor_id: e.target.value || null } })}
          />
        </div>
      </div>
      <div>
        <Label>Notes</Label>
        <textarea
          className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={data.header.notes || ""}
          onChange={(e) => onChange({ ...data, header: { ...data.header, notes: e.target.value || null } })}
        />
      </div>
      <div>
        <Label>Items</Label>
        <div className="space-y-4 mt-2">
          {data.lines.map((line, idx) => {
            // Ensure serials array matches quantity
            const currentSerials = line.serials || [];
            const quantity = line.quantity || 0;
            const serialsArray = Array.from({ length: Math.max(quantity, currentSerials.length) }, (_, i) => 
              currentSerials[i] || { serial_id: 0, serial_number: "" }
            );
            
            return (
              <div key={idx} className="border rounded p-4 space-y-3">
                <div className="grid grid-cols-4 gap-2">
                  <Input
                    placeholder="Part Number"
                    value={line.part_number}
                    onChange={(e) => {
                      const newLines = [...data.lines];
                      newLines[idx] = { ...line, part_number: e.target.value };
                      onChange({ ...data, lines: newLines });
                    }}
                  />
                  <Input
                    placeholder="Description"
                    value={line.description || ""}
                    onChange={(e) => {
                      const newLines = [...data.lines];
                      newLines[idx] = { ...line, description: e.target.value || null };
                      onChange({ ...data, lines: newLines });
                    }}
                  />
                  <Input
                    placeholder="Quantity"
                    type="number"
                    min="0"
                    value={line.quantity}
                    onChange={(e) => {
                      const newLines = [...data.lines];
                      const newQty = Math.max(0, Number(e.target.value) || 0);
                      const currentSerials = line.serials || [];
                      // Adjust serials array to match new quantity only if serials are enabled
                      let newSerials = currentSerials;
                      if (hasSerialsEnabled[idx]) {
                        newSerials = currentSerials.slice(0, newQty);
                        // Fill remaining slots with empty serials
                        while (newSerials.length < newQty) {
                          newSerials.push({ serial_id: 0, serial_number: "" });
                        }
                      }
                      newLines[idx] = { ...line, quantity: newQty, serials: newSerials };
                      onChange({ ...data, lines: newLines });
                    }}
                  />
                  <Input
                    placeholder="UOM"
                    value={line.uom || ""}
                    onChange={(e) => {
                      const newLines = [...data.lines];
                      newLines[idx] = { ...line, uom: e.target.value || null };
                      onChange({ ...data, lines: newLines });
                    }}
                  />
                </div>
                {quantity > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium">
                        Serial Numbers
                        {hasSerialsEnabled[idx] && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            ({serialsArray.filter(s => s.serial_number && s.serial_number.trim()).length} / {quantity})
                          </span>
                        )}
                      </Label>
                      <Button
                        type="button"
                        variant={hasSerialsEnabled[idx] ? "default" : "outline"}
                        size="sm"
                        onClick={() => {
                          const newEnabled = { ...hasSerialsEnabled };
                          const isEnabled = !hasSerialsEnabled[idx];
                          newEnabled[idx] = isEnabled;
                          setHasSerialsEnabled(newEnabled);
                          
                          if (isEnabled) {
                            // Initialize serials array when enabling
                            const newLines = [...data.lines];
                            const newSerials = Array.from({ length: quantity }, (_, i) => 
                              currentSerials[i] || { serial_id: 0, serial_number: "" }
                            );
                            newLines[idx] = { ...line, serials: newSerials };
                            onChange({ ...data, lines: newLines });
                          }
                        }}
                      >
                        {hasSerialsEnabled[idx] ? "Hide Serials" : `Add Serials (${quantity})`}
                      </Button>
                    </div>
                    {hasSerialsEnabled[idx] && (
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                        {serialsArray.slice(0, quantity).map((serial, serialIdx) => (
                          <Input
                            key={serialIdx}
                            placeholder={`Serial ${serialIdx + 1}`}
                            value={serial.serial_number}
                            onChange={(e) => {
                              const newLines = [...data.lines];
                              const newSerials = [...serialsArray];
                              newSerials[serialIdx] = { ...serial, serial_number: e.target.value };
                              newLines[idx] = { ...line, serials: newSerials };
                              onChange({ ...data, lines: newLines });
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function IssueEditor({ data, onChange }: { data: IssueData; onChange: (data: IssueData) => void }) {
  // Auto-enable serials if any line has serials with values
  const initialSerialsEnabled = data.lines.reduce((acc, line, idx) => {
    const hasSerials = line.serials && line.serials.some(s => s.serial_number && s.serial_number.trim());
    if (hasSerials) acc[idx] = true;
    return acc;
  }, {} as Record<number, boolean>);
  
  const [hasSerialsEnabled, setHasSerialsEnabled] = useState<Record<number, boolean>>(initialSerialsEnabled);
  
  // Set default reference number when dc_number changes (only if reference_number is not set)
  useEffect(() => {
    if (data.header.dc_number && !data.header.reference_number) {
      onChange({
        ...data,
        header: {
          ...data.header,
          reference_number: `CNS-${data.header.dc_number}`
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.header.dc_number]);
  
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        <div>
          <Label>Issue ID</Label>
          <Input
            value={data.header.issue_id}
            onChange={(e) => onChange({ ...data, header: { ...data.header, issue_id: Number(e.target.value) } })}
            type="number"
          />
        </div>
        <div>
          <Label>Issue Date</Label>
          <Input
            type="date"
            value={data.header.issue_date ? new Date(data.header.issue_date).toISOString().slice(0, 10) : ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, issue_date: e.target.value } })}
          />
        </div>
        <div>
          <Label>OGP Number</Label>
          <Input
            value={data.header.ogp_number || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, ogp_number: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>DC Number</Label>
          <Input
            value={data.header.dc_number || ""}
            onChange={(e) => {
              const newDcNumber = e.target.value || null;
              onChange({
                ...data,
                header: {
                  ...data.header,
                  dc_number: newDcNumber,
                  // Auto-update reference number if it matches the pattern
                  reference_number: newDcNumber && !data.header.reference_number
                    ? `CNS-${newDcNumber}`
                    : data.header.reference_number
                }
              });
            }}
          />
        </div>
        <div>
          <Label>SO Number</Label>
          <Input
            value={data.header.so_number || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, so_number: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>Reference Number</Label>
          <Input
            value={data.header.reference_number || (data.header.dc_number ? `CNS-${data.header.dc_number}` : "")}
            onChange={(e) => onChange({ ...data, header: { ...data.header, reference_number: e.target.value || null } })}
            placeholder={data.header.dc_number ? `CNS-${data.header.dc_number}` : "CNS-DCNUMBER"}
          />
        </div>
      </div>
      <div>
        <Label>Notes</Label>
        <textarea
          className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={data.header.notes || ""}
          onChange={(e) => onChange({ ...data, header: { ...data.header, notes: e.target.value || null } })}
        />
      </div>
      <div>
        <Label>Items</Label>
        <div className="space-y-4 mt-2">
          {data.lines.map((line, idx) => {
            // Ensure serials array matches quantity
            const currentSerials = line.serials || [];
            const quantity = line.quantity || 0;
            const serialsArray = Array.from({ length: Math.max(quantity, currentSerials.length) }, (_, i) => 
              currentSerials[i] || { serial_id: 0, serial_number: "" }
            );
            
            return (
              <div key={idx} className="border rounded p-4 space-y-3">
                <div className="grid grid-cols-4 gap-2">
                  <Input
                    placeholder="Part Number"
                    value={line.part_number}
                    onChange={(e) => {
                      const newLines = [...data.lines];
                      newLines[idx] = { ...line, part_number: e.target.value };
                      onChange({ ...data, lines: newLines });
                    }}
                  />
                  <Input
                    placeholder="Description"
                    value={line.description || ""}
                    onChange={(e) => {
                      const newLines = [...data.lines];
                      newLines[idx] = { ...line, description: e.target.value || null };
                      onChange({ ...data, lines: newLines });
                    }}
                  />
                  <Input
                    placeholder="Quantity"
                    type="number"
                    min="0"
                    value={line.quantity}
                    onChange={(e) => {
                      const newLines = [...data.lines];
                      const newQty = Math.max(0, Number(e.target.value) || 0);
                      const currentSerials = line.serials || [];
                      // Adjust serials array to match new quantity only if serials are enabled
                      let newSerials = currentSerials;
                      if (hasSerialsEnabled[idx]) {
                        newSerials = currentSerials.slice(0, newQty);
                        // Fill remaining slots with empty serials
                        while (newSerials.length < newQty) {
                          newSerials.push({ serial_id: 0, serial_number: "" });
                        }
                      }
                      newLines[idx] = { ...line, quantity: newQty, serials: newSerials };
                      onChange({ ...data, lines: newLines });
                    }}
                  />
                  <Input
                    placeholder="UOM"
                    value={line.uom || ""}
                    onChange={(e) => {
                      const newLines = [...data.lines];
                      newLines[idx] = { ...line, uom: e.target.value || null };
                      onChange({ ...data, lines: newLines });
                    }}
                  />
                </div>
                {quantity > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium">
                        Serial Numbers
                        {hasSerialsEnabled[idx] && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            ({serialsArray.filter(s => s.serial_number && s.serial_number.trim()).length} / {quantity})
                          </span>
                        )}
                      </Label>
                      <Button
                        type="button"
                        variant={hasSerialsEnabled[idx] ? "default" : "outline"}
                        size="sm"
                        onClick={() => {
                          const newEnabled = { ...hasSerialsEnabled };
                          const isEnabled = !hasSerialsEnabled[idx];
                          newEnabled[idx] = isEnabled;
                          setHasSerialsEnabled(newEnabled);
                          
                          if (isEnabled) {
                            // Initialize serials array when enabling
                            const newLines = [...data.lines];
                            const newSerials = Array.from({ length: quantity }, (_, i) => 
                              currentSerials[i] || { serial_id: 0, serial_number: "" }
                            );
                            newLines[idx] = { ...line, serials: newSerials };
                            onChange({ ...data, lines: newLines });
                          }
                        }}
                      >
                        {hasSerialsEnabled[idx] ? "Hide Serials" : `Add Serials (${quantity})`}
                      </Button>
                    </div>
                    {hasSerialsEnabled[idx] && (
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                        {serialsArray.slice(0, quantity).map((serial, serialIdx) => (
                          <Input
                            key={serialIdx}
                            placeholder={`Serial ${serialIdx + 1}`}
                            value={serial.serial_number}
                            onChange={(e) => {
                              const newLines = [...data.lines];
                              const newSerials = [...serialsArray];
                              newSerials[serialIdx] = { ...serial, serial_number: e.target.value };
                              newLines[idx] = { ...line, serials: newSerials };
                              onChange({ ...data, lines: newLines });
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TempIssueEditor({ data, onChange }: { data: TempIssueData; onChange: (data: TempIssueData) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Temp Issue ID</Label>
          <Input
            value={data.header.temp_issue_id}
            onChange={(e) => onChange({ ...data, header: { ...data.header, temp_issue_id: Number(e.target.value) } })}
            type="number"
          />
        </div>
        <div>
          <Label>Issue Time</Label>
          <Input
            type="datetime-local"
            value={data.header.issue_time ? new Date(data.header.issue_time).toISOString().slice(0, 16) : ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, issue_time: new Date(e.target.value).toISOString() } })}
          />
        </div>
        <div>
          <Label>Issued To</Label>
          <Input
            value={data.header.issued_to || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, issued_to: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>Expected Return Date</Label>
          <Input
            type="date"
            value={data.header.expected_return_date ? new Date(data.header.expected_return_date).toISOString().slice(0, 10) : ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, expected_return_date: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>Status</Label>
          <Input
            value={data.header.status || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, status: e.target.value || null } })}
          />
        </div>
      </div>
      <div>
        <Label>Notes</Label>
        <textarea
          className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={data.header.notes || ""}
          onChange={(e) => onChange({ ...data, header: { ...data.header, notes: e.target.value || null } })}
        />
      </div>
      <div>
        <Label>Items</Label>
        <div className="space-y-2 mt-2">
          {data.lines.map((line, idx) => (
            <div key={idx} className="border rounded p-3 grid grid-cols-4 gap-2">
              <Input
                placeholder="Part Number"
                value={line.part_number}
                onChange={(e) => {
                  const newLines = [...data.lines];
                  newLines[idx] = { ...line, part_number: e.target.value };
                  onChange({ ...data, lines: newLines });
                }}
              />
              <Input
                placeholder="Description"
                value={line.description || ""}
                onChange={(e) => {
                  const newLines = [...data.lines];
                  newLines[idx] = { ...line, description: e.target.value || null };
                  onChange({ ...data, lines: newLines });
                }}
              />
              <Input
                placeholder="Quantity"
                type="number"
                value={line.quantity}
                onChange={(e) => {
                  const newLines = [...data.lines];
                  newLines[idx] = { ...line, quantity: Number(e.target.value) };
                  onChange({ ...data, lines: newLines });
                }}
              />
              <Input
                placeholder="UOM"
                value={line.uom || ""}
                onChange={(e) => {
                  const newLines = [...data.lines];
                  newLines[idx] = { ...line, uom: e.target.value || null };
                  onChange({ ...data, lines: newLines });
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ItemEditor({ data, onChange }: { data: ItemData; onChange: (data: ItemData) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Part Number</Label>
          <Input
            value={data.item.part_number}
            onChange={(e) => onChange({ ...data, item: { ...data.item, part_number: e.target.value } })}
          />
        </div>
        <div>
          <Label>Description</Label>
          <Input
            value={data.item.description}
            onChange={(e) => onChange({ ...data, item: { ...data.item, description: e.target.value } })}
          />
        </div>
        <div>
          <Label>UOM</Label>
          <Input
            value={data.item.uom}
            onChange={(e) => onChange({ ...data, item: { ...data.item, uom: e.target.value } })}
          />
        </div>
        <div>
          <Label>Quantity</Label>
          <Input
            type="number"
            value={data.item.quantity}
            onChange={(e) => onChange({ ...data, item: { ...data.item, quantity: Number(e.target.value) } })}
          />
        </div>
        <div>
          <Label>Item Group</Label>
          <Input
            value={data.item.item_group_name || ""}
            onChange={(e) => onChange({ ...data, item: { ...data.item, item_group_name: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>Project</Label>
          <Input
            value={data.item.project_name || data.item.project_code || ""}
            onChange={(e) => onChange({ ...data, item: { ...data.item, project_name: e.target.value || null } })}
          />
        </div>
        <div>
          <Label>Location</Label>
          <Input
            value={data.item.item_location || ""}
            onChange={(e) => onChange({ ...data, item: { ...data.item, item_location: e.target.value || null } })}
          />
        </div>
      </div>
      <div>
        <Label className="text-lg font-semibold">Receipt History</Label>
        <div className="space-y-2 mt-2">
          {data.receipts.map((receipt, idx) => (
            <div key={idx} className="border rounded p-3 grid grid-cols-5 gap-2">
              <Input placeholder="Receipt ID" value={receipt.receipt_id} disabled />
              <Input placeholder="Date" value={receipt.receipt_date ? new Date(receipt.receipt_date).toISOString().slice(0, 10) : ""} disabled />
              <Input placeholder="PO Number" value={receipt.po_number || ""} disabled />
              <Input placeholder="IGP Number" value={receipt.igp_number || ""} disabled />
              <Input placeholder="Quantity" type="number" value={receipt.quantity} disabled />
            </div>
          ))}
        </div>
      </div>
      <div>
        <Label className="text-lg font-semibold">Issue History</Label>
        <div className="space-y-2 mt-2">
          {data.issues.map((issue, idx) => (
            <div key={idx} className="border rounded p-3 grid grid-cols-5 gap-2">
              <Input placeholder="Issue ID" value={issue.issue_id} disabled />
              <Input placeholder="Date" value={issue.issue_date ? new Date(issue.issue_date).toISOString().slice(0, 10) : ""} disabled />
              <Input placeholder="OGP Number" value={issue.ogp_number || ""} disabled />
              <Input placeholder="DC Number" value={issue.dc_number || ""} disabled />
              <Input placeholder="Quantity" type="number" value={issue.quantity} disabled />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function VendorEditor({ data, onChange }: { data: VendorData; onChange: (data: VendorData) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Vendor ID</Label>
          <Input
            value={data.vendor.vendor_id}
            onChange={(e) => onChange({ ...data, vendor: { ...data.vendor, vendor_id: Number(e.target.value) } })}
            type="number"
          />
        </div>
        <div>
          <Label>Vendor Name</Label>
          <Input
            value={data.vendor.vendor_name}
            onChange={(e) => onChange({ ...data, vendor: { ...data.vendor, vendor_name: e.target.value } })}
          />
        </div>
      </div>
      <div>
        <Label>Items</Label>
        <div className="space-y-2 mt-2">
          {data.items.map((item, idx) => (
            <div key={idx} className="border rounded p-3 grid grid-cols-5 gap-2">
              <Input
                placeholder="Part Number"
                value={item.part_number}
                onChange={(e) => {
                  const newItems = [...data.items];
                  newItems[idx] = { ...item, part_number: e.target.value };
                  onChange({ ...data, items: newItems });
                }}
              />
              <Input
                placeholder="Description"
                value={item.description}
                onChange={(e) => {
                  const newItems = [...data.items];
                  newItems[idx] = { ...item, description: e.target.value };
                  onChange({ ...data, items: newItems });
                }}
              />
              <Input
                placeholder="Quantity"
                type="number"
                value={item.quantity}
                onChange={(e) => {
                  const newItems = [...data.items];
                  newItems[idx] = { ...item, quantity: Number(e.target.value) };
                  onChange({ ...data, items: newItems });
                }}
              />
              <Input
                placeholder="PO Number"
                value={item.po_number || ""}
                onChange={(e) => {
                  const newItems = [...data.items];
                  newItems[idx] = { ...item, po_number: e.target.value || null };
                  onChange({ ...data, items: newItems });
                }}
              />
              <Input
                placeholder="IGP Number"
                value={item.igp_number || ""}
                onChange={(e) => {
                  const newItems = [...data.items];
                  newItems[idx] = { ...item, igp_number: e.target.value || null };
                  onChange({ ...data, items: newItems });
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DailyInOutEditor({ data, printMode, onPrintModeChange }: { 
  data: DailyInOutData; 
  onChange: (data: DailyInOutData) => void;
  printMode: DailyInOutPrintMode;
  onPrintModeChange: (mode: DailyInOutPrintMode) => void;
}) {
  const formatDate = (dateStr: string) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-GB', { 
      day: '2-digit', 
      month: 'short', 
      year: 'numeric' 
    });
  };

  const isDateRange = data.startDate !== data.endDate;
  const dateRangeText = isDateRange 
    ? `${formatDate(data.startDate)} to ${formatDate(data.endDate)}`
    : formatDate(data.startDate);

  const totalIssueQty = data.issues.reduce((sum, i) => sum + i.quantity, 0);
  const totalReceiptQty = data.receipts.reduce((sum, r) => sum + r.quantity, 0);

  return (
    <div className="space-y-6">
      {/* Header with date range and print mode */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 p-4 bg-muted/50 rounded-lg">
        <div>
          <Label className="text-sm text-muted-foreground">Date Range</Label>
          <p className="text-lg font-semibold">{dateRangeText}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label className="text-sm">Print Mode</Label>
          <div className="flex gap-2">
            <Button
              variant={printMode === "inward" ? "default" : "outline"}
              size="sm"
              onClick={() => onPrintModeChange("inward")}
              className="gap-1"
            >
              <Package className="h-4 w-4" />
              Inward Only
            </Button>
            <Button
              variant={printMode === "outward" ? "default" : "outline"}
              size="sm"
              onClick={() => onPrintModeChange("outward")}
              className="gap-1"
            >
              <FileText className="h-4 w-4" />
              Outward Only
            </Button>
            <Button
              variant={printMode === "both" ? "default" : "outline"}
              size="sm"
              onClick={() => onPrintModeChange("both")}
            >
              Both
            </Button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Total Outward (Issues)</p>
          <p className="text-2xl font-bold">{data.issues.length}</p>
          <p className="text-sm text-muted-foreground">Qty: {totalIssueQty}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Total Inward (Receipts)</p>
          <p className="text-2xl font-bold">{data.receipts.length}</p>
          <p className="text-sm text-muted-foreground">Qty: {totalReceiptQty}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Net Movement</p>
          <p className={`text-2xl font-bold ${totalReceiptQty - totalIssueQty >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {totalReceiptQty - totalIssueQty >= 0 ? '+' : ''}{totalReceiptQty - totalIssueQty}
          </p>
          <p className="text-sm text-muted-foreground">In - Out</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Total Transactions</p>
          <p className="text-2xl font-bold">{data.issues.length + data.receipts.length}</p>
          <p className="text-sm text-muted-foreground">Lines</p>
        </Card>
      </div>

      {/* Outward (Issues) Table */}
      {(printMode === "outward" || printMode === "both") && (
        <div>
          <Label className="text-lg font-semibold mb-4 block">
            Outward - Items Issued ({data.issues.length})
          </Label>
          <div className="rounded-md border">
            <div className="max-h-[400px] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background z-10">
                  <TableRow>
                    <TableHead className="w-[50px]">S/N</TableHead>
                    {isDateRange && <TableHead className="w-[100px]">Date</TableHead>}
                    <TableHead>OGP Number</TableHead>
                    <TableHead>Part Number</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead className="text-right w-[80px]">Qty</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.issues.length > 0 ? (
                    data.issues.map((issue, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="text-center">{idx + 1}</TableCell>
                        {isDateRange && <TableCell className="text-sm">{formatDate(issue.issue_date)}</TableCell>}
                        <TableCell>{issue.ogp_number || '—'}</TableCell>
                        <TableCell className="font-mono text-sm">{issue.part_number || '—'}</TableCell>
                        <TableCell className="max-w-[200px] truncate">{issue.description && issue.description.trim() ? issue.description : '—'}</TableCell>
                        <TableCell>{issue.project_name || '—'}</TableCell>
                        <TableCell className="text-right font-medium">{issue.quantity}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={isDateRange ? 7 : 6} className="text-center text-muted-foreground py-8">
                        No issues found for this period.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}

      {/* Inward (Receipts) Table */}
      {(printMode === "inward" || printMode === "both") && (
        <div>
          <Label className="text-lg font-semibold mb-4 block">
            Inward - Items Received ({data.receipts.length})
          </Label>
          <div className="rounded-md border">
            <div className="max-h-[400px] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-background z-10">
                  <TableRow>
                    <TableHead className="w-[50px]">S/N</TableHead>
                    {isDateRange && <TableHead className="w-[100px]">Date</TableHead>}
                    <TableHead>IGP Number</TableHead>
                    <TableHead>Part Number</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead className="text-right w-[80px]">Qty</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.receipts.length > 0 ? (
                    data.receipts.map((receipt, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="text-center">{idx + 1}</TableCell>
                        {isDateRange && <TableCell className="text-sm">{formatDate(receipt.receipt_date)}</TableCell>}
                        <TableCell>{receipt.igp_number || '—'}</TableCell>
                        <TableCell className="font-mono text-sm">{receipt.part_number || '—'}</TableCell>
                        <TableCell className="max-w-[200px] truncate">{receipt.description && receipt.description.trim() ? receipt.description : '—'}</TableCell>
                        <TableCell>{receipt.project_name || '—'}</TableCell>
                        <TableCell className="text-right font-medium">{receipt.quantity}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={isDateRange ? 7 : 6} className="text-center text-muted-foreground py-8">
                        No receipts found for this period.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ItemGroupSummaryEditor({ data }: { data: ItemGroupSummaryData; onChange: (data: ItemGroupSummaryData) => void }) {
  const [selectedItemGroup, setSelectedItemGroup] = useState<string>("all");
  const [itemGroups, setItemGroups] = useState<Array<{ item_group_id: number; name: string }>>([]);
  const [, setLoadingGroups] = useState(false);

  // Fetch item groups on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingGroups(true);
        const supabase = await createClient();
        const { data: groupsData, error } = await supabase
          .from("item_groups")
          .select("item_group_id, name")
          .order("name", { ascending: true });
        
        if (error) throw error;
        if (!cancelled) {
          setItemGroups((groupsData || []) as Array<{ item_group_id: number; name: string }>);
        }
      } catch (error) {
        console.error("Error fetching item groups:", error);
      } finally {
        if (!cancelled) {
          setLoadingGroups(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Filter summary data based on selected item group
  const filteredSummary = useMemo(() => {
    if (selectedItemGroup === "all") {
      return data.summary;
    }
    const groupId = selectedItemGroup === "null" ? null : Number(selectedItemGroup);
    return data.summary.filter(item => {
      if (groupId === null) {
        return item.item_group_id === null;
      }
      return item.item_group_id === groupId;
    });
  }, [data.summary, selectedItemGroup]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Label className="text-lg font-semibold">Item Group Summary ({filteredSummary.length})</Label>
        <div className="flex items-center gap-2">
          <Label htmlFor="item-group-filter" className="text-sm">Filter by Item Group:</Label>
          <Select value={selectedItemGroup} onValueChange={setSelectedItemGroup}>
            <SelectTrigger id="item-group-filter" className="w-[200px]">
              <SelectValue placeholder="All Groups" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Groups</SelectItem>
              <SelectItem value="null">No Group</SelectItem>
              {itemGroups.map((group) => (
                <SelectItem key={group.item_group_id} value={String(group.item_group_id)}>
                  {group.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="rounded-md border">
        <div className="max-h-[600px] overflow-y-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-background z-10">
              <TableRow>
                <TableHead className="w-[60px]">S/N</TableHead>
                <TableHead>Item Group</TableHead>
                <TableHead>Part Number</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Total Quantity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSummary.length > 0 ? (
                filteredSummary.map((item, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="text-center">{idx + 1}</TableCell>
                    <TableCell>{item.item_group_name || '—'}</TableCell>
                    <TableCell>{item.part_number || '—'}</TableCell>
                    <TableCell>{item.description && item.description.trim() ? item.description : '—'}</TableCell>
                    <TableCell className="text-right">{item.total_quantity}</TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    {selectedItemGroup === "all" 
                      ? "No items found." 
                      : "No items found for the selected item group."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

// HTML generation functions - full implementations copied from print modals
function generateReceiptHTML(data: ReceiptData): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Receipt ${data.header.receipt_id}</title>
        <style>
          body { 
            font-family: Arial, sans-serif; 
            margin: 0; 
            padding: 20px; 
            font-size: 12px;
            line-height: 1.4;
          }
          .header { 
            display: flex; 
            justify-content: flex-end; 
            align-items: flex-start; 
            margin-bottom: 30px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .document-title {
            text-align: right;
          }
          .document-title h1 {
            font-size: 18px;
            margin: 0 0 10px 0;
            font-weight: bold;
          }
          .recipient-info {
            font-size: 12px;
            line-height: 1.3;
          }
          .challan-details {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 20px;
            margin-bottom: 20px;
            padding: 15px 0;
            border-bottom: 1px solid #000;
          }
          .challan-details div {
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .challan-details label {
            font-weight: bold;
            font-size: 12px;
          }
          .challan-details span {
            font-size: 12px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
          }
          th, td { 
            border: 1px solid #000; 
            padding: 6px 4px; 
            text-align: left; 
            vertical-align: top;
            font-size: 11px;
          }
          th { 
            background-color: #f0f0f0; 
            font-weight: bold; 
            text-align: center;
          }
          .s-no { width: 40px; text-align: center; }
          .noun { width: 200px; }
          .part-no { width: 120px; }
          .serial-no { width: 120px; }
          .uom { width: 60px; text-align: center; }
          .qty { width: 60px; text-align: center; }
          .serial-list {
            font-size: 12px;
            line-height: 1.2;
          }
          @media print {
            body { margin: 0; padding: 15px; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="document-title">
            <h1>RECEIPT</h1>
            <div class="recipient-info">
              ${data.header.igp_number || 'N/A'}
            </div>
          </div>
        </div>
        
        <div class="challan-details">
          <div>
            <label>Date:</label>
            <span>${new Date(data.header.created_at).toLocaleDateString('en-GB')}</span>
          </div>
          <div>
            <label>PO Number:</label>
            <span>${data.header.po_number || '—'}</span>
          </div>
          <div>
            <label>PO Type:</label>
            <span>${data.header.po_type || '—'}</span>
          </div>
          <div>
            <label>Vendor:</label>
            <span>${data.header.vendors?.vendor_name || data.header.vendor_id || '—'}</span>
          </div>
          <div>
            <label>IGP Number:</label>
            <span>${data.header.igp_number || '—'}</span>
          </div>
          <div>
            <label>SO Number:</label>
            <span>${data.header.so_number || '—'}</span>
          </div>
        </div>
        
        ${data.header.notes ? `
        <div style="margin: 20px 0; padding: 10px; background-color: #f5f5f5; border-radius: 4px;">
          <strong>Notes:</strong><br>
          <span style="white-space: pre-wrap;">${data.header.notes}</span>
        </div>
        ` : ''}
        
        <table>
          <thead>
            <tr>
              <th class="s-no">S/N</th>
              <th class="noun">Description</th>
              <th class="part-no">Part No</th>
              <th class="serial-no">Serial No</th>
              <th class="uom">UoM</th>
              <th class="qty">Qty</th>
            </tr>
          </thead>
          <tbody>
            ${data.lines.length > 0 
              ? data.lines.map((line, index) => `
                <tr>
                  <td class="s-no">${index + 1}</td>
                  <td class="noun">${line.description || line.part_number || '—'}</td>
                  <td class="part-no">${line.part_number || '—'}</td>
                  <td class="serial-no serial-list">
                    ${line.serials && line.serials.length > 0 
                      ? line.serials.filter(s => s.serial_number && s.serial_number.trim()).map(s => s.serial_number).join('<br>') || '—'
                      : '—'
                    }
                  </td>
                  <td class="uom">${line.uom || 'Nos'}</td>
                  <td class="qty">${line.quantity || 0}</td>
                </tr>
              `).join('')
              : `<tr><td colspan="6" style="text-align: center; padding: 20px;">No items found on this receipt.</td></tr>`
            }
          </tbody>
        </table>
        
      </body>
    </html>
  `;
}

function generateIssueHTML(data: IssueData): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Issue #${data.header.issue_id}</title>
        <style>
          body { 
            font-family: Arial, sans-serif; 
            margin: 0; 
            padding: 20px; 
            font-size: 12px;
            line-height: 1.4;
          }
          .header { 
            margin-bottom: 20px;
            padding-bottom: 10px;
            width: 100%;
            position: relative;
          }
          .header-top-row {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 10px;
          }
          .company-info {
            flex: 0 0 50%;
          }
          .company-logo {
            margin-bottom: 5px;
            height: 60px;
            min-height: 60px;
          }
          .company-name-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 8px;
            width: 100%;
            position: relative;
            padding-right: 0;
          }
          .company-name {
            font-size: 14px;
            font-weight: bold;
          }
          .company-address {
            font-size: 11px;
            line-height: 1.4;
            margin-bottom: 5px;
          }
          .company-contact {
            font-size: 11px;
          }
          .document-title {
            text-align: center;
            width: 100%;
            margin-top: 10px;
          }
          .document-title h1 {
            font-size: 18px;
            font-weight: bold;
            margin: 0;
            text-decoration: underline;
            text-align: center;
          }
          .recipient-info {
            position: absolute;
            right: 0;
            text-align: right;
            white-space: nowrap;
          }
          .recipient-name {
            font-weight: bold;
            font-size: 14px;
          }
          .dc-number-display {
            font-size: 11px;
            margin-top: 4px;
          }
          .challan-details {
            display: grid;
            grid-template-columns: repeat(5, 1fr);
            gap: 15px;
            margin: 15px 0;
            padding: 10px 0;
            border-top: 1px solid #000;
            border-bottom: 1px solid #000;
            font-size: 12px;
          }
          .challan-details div {
            display: flex;
            flex-direction: row;
            justify-content: space-between;
            align-items: center;
          }
          .challan-details label {
            font-weight: bold;
            margin-right: 5px;
          }
          .challan-details span {
            flex: 1;
            text-align: right;
          }
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin: 20px 0;
            font-size: 11px;
          }
          th, td { 
            border: 1px solid #000; 
            padding: 6px 4px; 
            text-align: left; 
            vertical-align: top;
          }
          th { 
            background-color: #f0f0f0; 
            font-weight: bold; 
            text-align: center;
          }
          .s-no { width: 40px; text-align: center; }
          .noun { width: 200px; }
          .part-no { width: 120px; }
          .serial-no { width: 150px; }
          .serial-list {
            font-size: 12px;
            line-height: 1.2;
          }
          .uom { width: 60px; text-align: center; }
          .qty { width: 60px; text-align: center; }
          .signatures {
            display: flex;
            justify-content: space-between;
            margin-top: 40px;
            padding-top: 20px;
          }
          .signature-box {
            width: 200px;
            text-align: center;
          }
          .signature-box h4 {
            margin: 0 0 40px 0;
            font-size: 12px;
            font-weight: bold;
            border-bottom: 1px solid #000;
            padding-bottom: 5px;
          }
          .signature-line {
            height: 40px;
            border-bottom: 1px solid #000;
            margin-bottom: 5px;
          }
          @media print {
            body { margin: 0; padding: 15px; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="header-top-row">
            <div class="company-info">
              <div class="company-logo">
                <!-- Space reserved for pre-printed logo -->
              </div>
              <div class="company-address">
                70-A, XX Commercial Area, Phase III,<br>
                Defence Housing Authority Lahore- Pakistan.
              </div>
              <div class="company-contact">
                Tel: +92 42 32560257 Fax: +92 42 32560258<br>
                E-mail: Info@cnse.com.pk Web:
              </div>
            </div>
          </div>
          <div class="company-name-row">
            <div class="company-name">CNS ENGINEERING</div>
            <div class="recipient-info">
              <div class="recipient-name">${data.header.projects?.project_name || 'N/A'}</div>
            </div>
          </div>
          <div class="document-title">
            <h1 style="text-decoration: underline;">Delivery Challan</h1>
          </div>
        </div>
        
        <div class="challan-details">
          <div>
            <label>Ref:-</label>
            <span>${data.header.reference_number || (data.header.dc_number ? `CNS-${data.header.dc_number}` : `CNS-${String(data.header.issue_id).padStart(9, '0')}`)}</span>
          </div>
          <div>
            <label>SO#</label>
            <span>${data.header.so_number || '—'}</span>
          </div>
          <div>
            <label>Date:-</label>
            <span>${new Date(data.header.issue_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/,/g, '')}</span>
          </div>
          <div>
            <label>DC#</label>
            <span>${data.header.dc_number || '—'}</span>
          </div>
          <div>
            <label>OGP#</label>
            <span>${data.header.ogp_number || '—'}</span>
          </div>
        </div>
        
        ${data.header.notes ? `
        <div class="notes-section" style="margin: 20px 0; padding: 10px; border: 1px solid #ccc; background-color: #f9f9f9;">
          <h4 style="margin: 0 0 10px 0; font-size: 14px; font-weight: bold;">Notes:</h4>
          <p style="margin: 0; font-size: 12px; line-height: 1.4;">${data.header.notes}</p>
        </div>
        ` : ''}
        
        <table>
            <thead>
            <tr>
              <th class="s-no">#</th>
              <th class="noun">Item Description</th>
              <th class="part-no">Part #</th>
              <th class="serial-no">S/N</th>
              <th class="uom">UoM</th>
              <th class="qty">Qty</th>
            </tr>
          </thead>
          <tbody>
            ${data.lines.map((line, index) => `
              <tr>
                <td class="s-no">${index + 1}</td>
                <td class="noun">${line.description || line.part_number}</td>
                <td class="part-no">${line.part_number}</td>
                <td class="serial-no serial-list">${line.serials && line.serials.length > 0 && line.serials.some(s => s.serial_number && s.serial_number.trim()) 
                  ? line.serials.filter(s => s.serial_number && s.serial_number.trim()).map(serial => serial.serial_number).join('<br>')
                  : '—'}</td>
                <td class="uom">${line.uom || 'Nos'}</td>
                <td class="qty">${line.quantity}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        
        <div class="signatures">
          <div class="signature-box">
            <h4>Approved By</h4>
            <div class="signature-line"></div>
          </div>
          <div class="signature-box">
            <h4>Received By</h4>
            <div class="signature-line"></div>
          </div>
        </div>
        
      </body>
    </html>
  `;
}

function generateTempIssueHTML(data: TempIssueData): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Temporary Issue #${data.header.temp_issue_id}</title>
        <style>
          body { 
            font-family: Arial, sans-serif; 
            margin: 0; 
            padding: 20px; 
            font-size: 12px;
            line-height: 1.4;
          }
          .header { 
            display: flex; 
            justify-content: space-between; 
            align-items: flex-start; 
            margin-bottom: 30px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .company-info {
            flex: 1;
          }
          .company-logo {
            margin-bottom: 5px;
          }
          .company-logo img {
            max-height: 60px;
            width: auto;
            object-fit: contain;
          }
          .company-name {
            font-size: 14px;
            font-weight: bold;
            margin-bottom: 8px;
          }
          .company-address {
            font-size: 11px;
            line-height: 1.3;
            margin-bottom: 5px;
          }
          .company-contact {
            font-size: 11px;
          }
          .document-title {
            text-align: center;
            flex: 1;
          }
          .document-title h1 {
            font-size: 20px;
            font-weight: bold;
            margin: 0 0 10px 0;
          }
          .recipient-info {
            text-align: center;
            font-size: 14px;
            font-weight: bold;
          }
          .issue-details {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 20px;
            margin: 20px 0;
            font-size: 12px;
          }
          .issue-details div {
            display: flex;
            flex-direction: column;
          }
          .issue-details label {
            font-weight: bold;
            margin-bottom: 5px;
          }
          .issue-details span {
            padding: 5px;
            border-bottom: 1px solid #ccc;
          }
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin: 20px 0;
            font-size: 11px;
          }
          th, td { 
            border: 1px solid #000; 
            padding: 6px 4px; 
            text-align: left; 
            vertical-align: top;
          }
          th { 
            background-color: #f0f0f0; 
            font-weight: bold; 
            text-align: center;
          }
          .s-no { width: 40px; text-align: center; }
          .description { width: 250px; }
          .part-no { width: 120px; }
          .uom { width: 60px; text-align: center; }
          .qty { width: 60px; text-align: center; }
          .signatures {
            display: flex;
            justify-content: space-between;
            margin-top: 60px;
            padding-top: 20px;
          }
          .signature-box {
            width: 250px;
            text-align: center;
          }
          .signature-box h4 {
            margin: 0 0 50px 0;
            font-size: 12px;
            font-weight: bold;
            border-bottom: 1px solid #000;
            padding-bottom: 5px;
          }
          .signature-line {
            height: 50px;
            border-bottom: 1px solid #000;
            margin-bottom: 5px;
          }
          .signature-label {
            font-size: 11px;
            color: #666;
            margin-top: 5px;
          }
          .notes-section {
            margin: 20px 0;
            padding: 10px;
            border: 1px solid #ccc;
            background-color: #f9f9f9;
          }
          .notes-section h4 {
            margin: 0 0 10px 0;
            font-size: 14px;
            font-weight: bold;
          }
          .notes-section p {
            margin: 0;
            font-size: 12px;
            line-height: 1.4;
          }
          @media print {
            body { margin: 0; padding: 15px; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="company-info">
            <div class="company-logo">
              <img src="/cns_logo.png" alt="CNS Logo" />
            </div>
            <div class="company-name">CNS ENGINEERING</div>
            <div class="company-address">
              70-A, XX Commercial Area, Phase III,<br>
              Defence Housing Authority Lahore- Pakistan.
            </div>
            <div class="company-contact">
              Tel: +92 42 32560257 Fax: +92 42 32560258<br>
              E-mail: Info@cnse.com.pk Web:
            </div>
          </div>
          <div class="document-title">
            <h1>Temporary Issue</h1>
            <div class="recipient-info">
              ${data.header.project_name || 'N/A'}
            </div>
          </div>
        </div>
        
        <div class="issue-details">
          <div>
            <label>Temporary Issue ID:</label>
            <span>#${data.header.temp_issue_id}</span>
          </div>
          <div>
            <label>Issue Date:</label>
            <span>${new Date(data.header.issue_time).toLocaleDateString('en-GB')} ${new Date(data.header.issue_time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <div>
            <label>Issued To:</label>
            <span>${data.header.issued_to || '—'}</span>
          </div>
          <div>
            <label>Expected Return Date:</label>
            <span>${data.header.expected_return_date ? new Date(data.header.expected_return_date).toLocaleDateString('en-GB') : '—'}</span>
          </div>
          <div>
            <label>Status:</label>
            <span>${data.header.status || 'ISSUED'}</span>
          </div>
          <div>
            <label>Project:</label>
            <span>${data.header.project_name || data.header.project_code || '—'}</span>
          </div>
        </div>
        
        ${data.header.notes ? `
        <div class="notes-section">
          <h4>Notes:</h4>
          <p>${data.header.notes}</p>
        </div>
        ` : ''}
        
        <table>
          <thead>
            <tr>
              <th class="s-no">S/N</th>
              <th class="description">Description</th>
              <th class="part-no">Part Number</th>
              <th class="uom">UoM</th>
              <th class="qty">Quantity</th>
            </tr>
          </thead>
          <tbody>
            ${data.lines.map((line, index) => `
              <tr>
                <td class="s-no">${index + 1}</td>
                <td class="description">${line.description || line.part_number}</td>
                <td class="part-no">${line.part_number}</td>
                <td class="uom">${line.uom || 'Nos'}</td>
                <td class="qty">${line.quantity}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        
        <div class="signatures">
          <div class="signature-box">
            <h4>Issued By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Authorized Signature</div>
          </div>
          <div class="signature-box">
            <h4>Received By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Signature & Date</div>
          </div>
        </div>
        
      </body>
    </html>
  `;
}

function generateItemHTML(data: ItemData): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Item Details - ${data.item.part_number}</title>
        <style>
          body { 
            font-family: Arial, sans-serif; 
            margin: 0; 
            padding: 20px; 
            font-size: 12px;
            line-height: 1.4;
          }
          .header { 
            display: flex; 
            justify-content: space-between; 
            align-items: flex-start; 
            margin-bottom: 30px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .document-title {
            flex: 1;
            text-align: center;
          }
          .document-title h1 {
            font-size: 20px;
            font-weight: bold;
            margin: 0 0 10px 0;
          }
          .item-info {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 15px;
            margin: 20px 0;
            padding: 15px;
            background-color: #f5f5f5;
            border: 1px solid #ddd;
            border-radius: 4px;
          }
          .item-info div {
            display: flex;
            flex-direction: column;
          }
          .item-info label {
            font-weight: bold;
            font-size: 11px;
            color: #666;
            margin-bottom: 4px;
          }
          .item-info span {
            font-size: 12px;
          }
          .section {
            margin: 30px 0;
            page-break-inside: avoid;
          }
          .section-title {
            font-size: 16px;
            font-weight: bold;
            margin-bottom: 15px;
            padding-bottom: 8px;
            border-bottom: 2px solid #000;
          }
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin: 10px 0;
            font-size: 11px;
          }
          th, td { 
            border: 1px solid #000; 
            padding: 6px 4px; 
            text-align: left; 
            vertical-align: top;
          }
          th { 
            background-color: #f0f0f0; 
            font-weight: bold; 
            text-align: center;
          }
          .text-right {
            text-align: right;
          }
          .text-center {
            text-align: center;
          }
          @media print {
            body { margin: 0; padding: 15px; }
            .no-print { display: none; }
            .section {
              page-break-inside: avoid;
            }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="document-title">
            <h1>Item Details Report</h1>
            <div style="font-size: 14px; font-weight: bold;">
              ${data.item.part_number}
            </div>
          </div>
        </div>
        
        <div class="item-info">
          <div>
            <label>Part Number</label>
            <span>${data.item.part_number}</span>
          </div>
          <div>
            <label>Description</label>
            <span>${data.item.description}</span>
          </div>
          <div>
            <label>UOM</label>
            <span>${data.item.uom}</span>
          </div>
          <div>
            <label>Current Quantity</label>
            <span style="font-weight: bold; font-size: 14px;">${data.item.quantity}</span>
          </div>
          <div>
            <label>Item Group</label>
            <span>${data.item.item_group_name || "—"}</span>
          </div>
          <div>
            <label>Project</label>
            <span>${data.item.project_name || data.item.project_code || "—"}</span>
          </div>
          ${data.item.item_location ? `
          <div>
            <label>Location</label>
            <span>${data.item.item_location}</span>
          </div>
          ` : ''}
        </div>
        
        <div class="section">
          <div class="section-title">Receipt History (${data.receipts.length})</div>
          <table>
            <thead>
              <tr>
                <th style="width: 80px;">Receipt ID</th>
                <th style="width: 100px;">Date</th>
                <th style="width: 120px;">PO Number</th>
                <th style="width: 120px;">IGP Number</th>
                <th>Vendor</th>
                <th style="width: 80px;" class="text-right">Quantity</th>
              </tr>
            </thead>
            <tbody>
              ${data.receipts.length > 0 
                ? data.receipts.map((receipt) => `
                  <tr>
                    <td class="text-center">#${receipt.receipt_id}</td>
                    <td>${new Date(receipt.receipt_date).toLocaleDateString()}</td>
                    <td>${receipt.po_number || "—"}</td>
                    <td>${receipt.igp_number || "—"}</td>
                    <td>${receipt.vendor_name || "—"}</td>
                    <td class="text-right">${receipt.quantity}</td>
                  </tr>
                `).join('')
                : `<tr><td colspan="6" style="text-align: center; padding: 20px;">No receipt history found.</td></tr>`
              }
            </tbody>
          </table>
        </div>
        
        <div class="section">
          <div class="section-title">Issue History (${data.issues.length})</div>
          <table>
            <thead>
              <tr>
                <th style="width: 80px;">Issue ID</th>
                <th style="width: 100px;">Date</th>
                <th style="width: 120px;">OGP Number</th>
                <th style="width: 120px;">DC Number</th>
                <th>Project</th>
                <th style="width: 80px;" class="text-right">Quantity</th>
              </tr>
            </thead>
            <tbody>
              ${data.issues.length > 0 
                ? data.issues.map((issue) => `
                  <tr>
                    <td class="text-center">#${issue.issue_id}</td>
                    <td>${new Date(issue.issue_date).toLocaleDateString()}</td>
                    <td>${issue.ogp_number || "—"}</td>
                    <td>${issue.dc_number || "—"}</td>
                    <td>${issue.project_name || "—"}</td>
                    <td class="text-right">${issue.quantity}</td>
                  </tr>
                `).join('')
                : `<tr><td colspan="6" style="text-align: center; padding: 20px;">No issue history found.</td></tr>`
              }
            </tbody>
          </table>
        </div>
        
        <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; text-align: center; font-size: 10px; color: #666;">
          Generated: ${new Date().toLocaleString()}
        </div>
        
      </body>
    </html>
  `;
}

function generateVendorHTML(data: VendorData): string {
  const currentDate = new Date().toLocaleDateString();
  
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Vendor Items - ${data.vendor.vendor_name}</title>
        <style>
          @media print {
            @page {
              margin: 1cm;
              size: A4;
            }
            body {
              margin: 0;
              padding: 0;
            }
            .no-print {
              display: none;
            }
          }
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          body {
            font-family: Arial, sans-serif;
            padding: 20px;
            color: #000;
            background: #fff;
          }
          .header {
            text-align: center;
            margin-bottom: 30px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .header h1 {
            font-size: 24px;
            margin-bottom: 10px;
            font-weight: bold;
          }
          .header .subtitle {
            font-size: 14px;
            color: #666;
          }
          .vendor-info {
            margin-bottom: 25px;
            padding: 15px;
            background: #f5f5f5;
            border-radius: 5px;
          }
          .vendor-info h2 {
            font-size: 18px;
            margin-bottom: 10px;
            font-weight: bold;
          }
          .vendor-info p {
            margin: 5px 0;
            font-size: 14px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
            font-size: 12px;
          }
          thead {
            background: #333;
            color: #fff;
          }
          th {
            padding: 10px;
            text-align: left;
            font-weight: bold;
            border: 1px solid #000;
          }
          td {
            padding: 8px 10px;
            border: 1px solid #000;
          }
          tbody tr:nth-child(even) {
            background: #f9f9f9;
          }
          .text-right {
            text-align: right;
          }
          .text-center {
            text-align: center;
          }
          .footer {
            margin-top: 30px;
            padding-top: 15px;
            border-top: 1px solid #ccc;
            font-size: 12px;
            color: #666;
            text-align: center;
          }
          .s-no {
            width: 5%;
            text-align: center;
          }
          .part-no {
            width: 15%;
          }
          .description {
            width: 30%;
          }
          .quantity {
            width: 10%;
            text-align: right;
          }
          .po-number {
            width: 15%;
          }
          .igp-number {
            width: 15%;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Vendor Items Report</h1>
          <div class="subtitle">Generated on ${currentDate}</div>
        </div>

        <div class="vendor-info">
          <h2>Vendor Information</h2>
          <p><strong>Vendor ID:</strong> ${data.vendor.vendor_id}</p>
          <p><strong>Vendor Name:</strong> ${data.vendor.vendor_name}</p>
        </div>

        <table>
          <thead>
            <tr>
              <th class="s-no">S/N</th>
              <th class="part-no">Part Number</th>
              <th class="description">Description</th>
              <th class="quantity">Quantity</th>
              <th class="po-number">PO Number</th>
              <th class="igp-number">IGP Number</th>
            </tr>
          </thead>
          <tbody>
            ${data.items.length > 0 
              ? data.items.map((item, index) => `
                <tr>
                  <td class="s-no">${index + 1}</td>
                  <td class="part-no">${item.part_number || '—'}</td>
                  <td class="description">${item.description || '—'}</td>
                  <td class="quantity">${item.quantity || 0}</td>
                  <td class="po-number">${item.po_number || '—'}</td>
                  <td class="igp-number">${item.igp_number || '—'}</td>
                </tr>
              `).join('')
              : `<tr><td colspan="6" class="text-center" style="padding: 20px;">No items found for this vendor.</td></tr>`
            }
          </tbody>
        </table>

        <div class="footer">
          <p>Total Items: ${data.items.length}</p>
          <p>Total Quantity: ${data.items.reduce((sum, item) => sum + item.quantity, 0)}</p>
        </div>
      </body>
    </html>
  `;
}

function generateDailyInOutHTML(data: DailyInOutData, mode: DailyInOutPrintMode): string {
  const formatDate = (dateStr: string) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-GB', { 
      day: '2-digit', 
      month: 'short', 
      year: 'numeric' 
    });
  };

  const isDateRange = data.startDate !== data.endDate;
  const dateRangeText = isDateRange 
    ? `${formatDate(data.startDate)} to ${formatDate(data.endDate)}`
    : formatDate(data.startDate);

  const showInward = mode === "inward" || mode === "both";
  const showOutward = mode === "outward" || mode === "both";

  const totalIssueQty = data.issues.reduce((sum, i) => sum + i.quantity, 0);
  const totalReceiptQty = data.receipts.reduce((sum, r) => sum + r.quantity, 0);

  // Generate title based on mode
  let reportTitle = "Inventory Movement Report";
  if (mode === "inward") {
    reportTitle = "Inward Report (Receipts)";
  } else if (mode === "outward") {
    reportTitle = "Outward Report (Issues)";
  }

  // Generate issues table HTML
  const issuesTableHTML = showOutward ? `
    <div class="section">
      <div class="section-title">Outward - Items Issued (${data.issues.length} items, Total Qty: ${totalIssueQty})</div>
      <table>
        <thead>
          <tr>
            <th class="s-no">S/N</th>
            ${isDateRange ? '<th class="date-col">Date</th>' : ''}
            <th class="ogp-igp">OGP Number</th>
            <th class="part-number">Part Number</th>
            <th class="description">Description</th>
            <th class="project-name">Project</th>
            <th class="quantity">Qty</th>
          </tr>
        </thead>
        <tbody>
          ${data.issues.length > 0 
            ? data.issues.map((issue, index) => `
              <tr>
                <td class="text-center">${index + 1}</td>
                ${isDateRange ? `<td class="date-col">${formatDate(issue.issue_date)}</td>` : ''}
                <td>${issue.ogp_number || '—'}</td>
                <td class="font-mono">${issue.part_number || '—'}</td>
                <td>${issue.description && issue.description.trim() ? issue.description : '—'}</td>
                <td>${issue.project_name || '—'}</td>
                <td class="text-right">${issue.quantity}</td>
              </tr>
            `).join('')
            : `<tr><td colspan="${isDateRange ? 7 : 6}" class="text-center" style="padding: 20px;">No issues found for this period.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  ` : '';

  // Generate receipts table HTML
  const receiptsTableHTML = showInward ? `
    <div class="section">
      <div class="section-title">Inward - Items Received (${data.receipts.length} items, Total Qty: ${totalReceiptQty})</div>
      <table>
        <thead>
          <tr>
            <th class="s-no">S/N</th>
            ${isDateRange ? '<th class="date-col">Date</th>' : ''}
            <th class="ogp-igp">IGP Number</th>
            <th class="part-number">Part Number</th>
            <th class="description">Description</th>
            <th class="project-name">Project</th>
            <th class="quantity">Qty</th>
          </tr>
        </thead>
        <tbody>
          ${data.receipts.length > 0 
            ? data.receipts.map((receipt, index) => `
              <tr>
                <td class="text-center">${index + 1}</td>
                ${isDateRange ? `<td class="date-col">${formatDate(receipt.receipt_date)}</td>` : ''}
                <td>${receipt.igp_number || '—'}</td>
                <td class="font-mono">${receipt.part_number || '—'}</td>
                <td>${receipt.description && receipt.description.trim() ? receipt.description : '—'}</td>
                <td>${receipt.project_name || '—'}</td>
                <td class="text-right">${receipt.quantity}</td>
              </tr>
            `).join('')
            : `<tr><td colspan="${isDateRange ? 7 : 6}" class="text-center" style="padding: 20px;">No receipts found for this period.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  ` : '';

  // Generate summary section based on mode
  let summaryHTML = '';
  if (mode === "both") {
    summaryHTML = `
      <div class="summary">
        <div class="summary-grid">
          <div class="summary-card outward">
            <div class="summary-card-title">Outward (Issues)</div>
            <div class="summary-card-value">${data.issues.length} items</div>
            <div class="summary-card-qty">Total Qty: ${totalIssueQty}</div>
          </div>
          <div class="summary-card inward">
            <div class="summary-card-title">Inward (Receipts)</div>
            <div class="summary-card-value">${data.receipts.length} items</div>
            <div class="summary-card-qty">Total Qty: ${totalReceiptQty}</div>
          </div>
          <div class="summary-card net">
            <div class="summary-card-title">Net Movement</div>
            <div class="summary-card-value">
              ${totalReceiptQty - totalIssueQty >= 0 ? '+' : ''}${totalReceiptQty - totalIssueQty}
            </div>
            <div class="summary-card-qty">In - Out</div>
          </div>
        </div>
      </div>
    `;
  } else if (mode === "outward") {
    summaryHTML = `
      <div class="summary">
        <div class="summary-single">
          <span class="summary-label">Total Outward Items:</span>
          <span class="summary-value">${data.issues.length}</span>
        </div>
        <div class="summary-single">
          <span class="summary-label">Total Outward Quantity:</span>
          <span class="summary-value">${totalIssueQty}</span>
        </div>
      </div>
    `;
  } else if (mode === "inward") {
    summaryHTML = `
      <div class="summary">
        <div class="summary-single">
          <span class="summary-label">Total Inward Items:</span>
          <span class="summary-value">${data.receipts.length}</span>
        </div>
        <div class="summary-single">
          <span class="summary-label">Total Inward Quantity:</span>
          <span class="summary-value">${totalReceiptQty}</span>
        </div>
      </div>
    `;
  }

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${reportTitle} - ${dateRangeText}</title>
        <style>
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          html, body {
            width: 100%;
            height: auto;
          }
          body {
            font-family: Arial, sans-serif;
            padding: 15px;
            color: #000;
            background: #fff;
            font-size: 11px;
          }
          .header {
            text-align: center;
            margin-bottom: 15px;
            border-bottom: 2px solid #000;
            padding-bottom: 10px;
          }
          .header h1 {
            font-size: 18px;
            margin-bottom: 5px;
            font-weight: bold;
          }
          .header .date {
            font-size: 12px;
            color: #000;
          }
          .header .mode-badge {
            display: inline-block;
            margin-top: 5px;
            padding: 3px 10px;
            background: #000;
            color: #fff;
            font-size: 10px;
            font-weight: bold;
            text-transform: uppercase;
            border: 1px solid #000;
          }
          .section {
            margin-bottom: 20px;
          }
          .section-title {
            font-size: 13px;
            font-weight: bold;
            margin-bottom: 8px;
            padding: 6px 10px;
            background: #f0f0f0;
            border-left: 4px solid #000;
            color: #000;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
          }
          thead {
            background: #000;
            color: #fff;
          }
          th {
            padding: 6px 4px;
            text-align: left;
            font-weight: bold;
            border: 1px solid #000;
          }
          td {
            padding: 4px;
            border: 1px solid #000;
          }
          tbody tr:nth-child(even) {
            background: #f5f5f5;
          }
          .text-right {
            text-align: right;
          }
          .text-center {
            text-align: center;
          }
          .font-mono {
            font-family: monospace;
            font-size: 9px;
          }
          .s-no {
            width: 4%;
            text-align: center;
          }
          .date-col {
            width: 10%;
          }
          .ogp-igp {
            width: 12%;
          }
          .part-number {
            width: 14%;
          }
          .description {
            width: ${isDateRange ? '22%' : '28%'};
          }
          .project-name {
            width: 16%;
          }
          .quantity {
            width: 8%;
            text-align: right;
          }
          .summary {
            margin-top: 20px;
            padding: 10px;
            border: 2px solid #000;
          }
          .summary-grid {
            display: table;
            width: 100%;
          }
          .summary-card {
            display: table-cell;
            width: 33.33%;
            padding: 10px;
            text-align: center;
            border: 1px solid #000;
          }
          .summary-card-title {
            font-size: 10px;
            color: #000;
            margin-bottom: 3px;
            font-weight: bold;
          }
          .summary-card-value {
            font-size: 16px;
            font-weight: bold;
            color: #000;
          }
          .summary-card-qty {
            font-size: 9px;
            color: #000;
            margin-top: 4px;
          }
          .summary-single {
            display: table;
            width: 100%;
            padding: 8px 0;
            border-bottom: 1px solid #000;
          }
          .summary-single:last-child {
            border-bottom: none;
          }
          .summary-label {
            display: table-cell;
            font-weight: 600;
            color: #000;
          }
          .summary-value {
            display: table-cell;
            text-align: right;
            font-weight: bold;
            color: #000;
          }
          .footer {
            margin-top: 20px;
            text-align: center;
            font-size: 9px;
            color: #333;
            border-top: 1px solid #000;
            padding-top: 10px;
          }
          @media print {
            @page {
              margin: 0.5cm;
              size: A4;
            }
            html, body {
              width: 210mm;
              height: auto;
              margin: 0;
              padding: 10px;
              font-size: 10px;
            }
            .header {
              margin-bottom: 10px;
              padding-bottom: 8px;
            }
            .header h1 {
              font-size: 16px;
            }
            .section {
              margin-bottom: 15px;
            }
            table {
              font-size: 9px;
            }
            th, td {
              padding: 3px 4px;
            }
            thead {
              display: table-header-group;
            }
            tr {
              page-break-inside: avoid;
            }
            .summary {
              margin-top: 15px;
            }
            .no-print {
              display: none !important;
            }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${reportTitle}</h1>
          <div class="date">${isDateRange ? 'Period' : 'Date'}: ${dateRangeText}</div>
          <div class="mode-badge">${mode === 'inward' ? 'Inward Only' : mode === 'outward' ? 'Outward Only' : 'Complete Report'}</div>
        </div>

        ${showOutward ? issuesTableHTML : ''}
        ${showInward ? receiptsTableHTML : ''}
        ${summaryHTML}

        <div class="footer">
          Generated on ${new Date().toLocaleString('en-GB')}
        </div>
      </body>
    </html>
  `;
}

function generateItemGroupSummaryHTML(data: ItemGroupSummaryData): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Item Group Summary</title>
        <style>
          @media print {
            @page {
              margin: 1cm;
              size: A4;
            }
            body {
              margin: 0;
              padding: 0;
            }
            .no-print {
              display: none;
            }
          }
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          body {
            font-family: Arial, sans-serif;
            padding: 20px;
            color: #000;
            background: #fff;
          }
          .header {
            text-align: center;
            margin-bottom: 30px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .header h1 {
            font-size: 24px;
            margin-bottom: 10px;
            font-weight: bold;
          }
          .section {
            margin-bottom: 40px;
            page-break-inside: avoid;
          }
          .section-title {
            font-size: 18px;
            font-weight: bold;
            margin-bottom: 15px;
            padding-bottom: 8px;
            border-bottom: 2px solid #000;
            color: #333;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
            font-size: 12px;
          }
          thead {
            background: #333;
            color: #fff;
          }
          th {
            padding: 10px 8px;
            text-align: left;
            font-weight: bold;
            border: 1px solid #000;
          }
          td {
            padding: 8px;
            border: 1px solid #000;
          }
          tbody tr:nth-child(even) {
            background: #f9f9f9;
          }
          .text-right {
            text-align: right;
          }
          .text-center {
            text-align: center;
          }
          .s-no {
            width: 5%;
            text-align: center;
          }
          .item-group {
            width: 20%;
          }
          .part-number {
            width: 20%;
          }
          .description {
            width: 40%;
          }
          .quantity {
            width: 15%;
            text-align: right;
          }
          .summary {
            margin-top: 30px;
            padding: 15px;
            background: #f5f5f5;
            border-radius: 5px;
            font-size: 14px;
          }
          .summary-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 8px;
          }
          .summary-label {
            font-weight: bold;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Item Group Summary</h1>
          <div class="date">All Items Grouped by Item Group</div>
        </div>

        <div class="section">
          <div class="section-title">Items by Item Group</div>
          <table>
            <thead>
              <tr>
                <th class="s-no">S/N</th>
                <th class="item-group">Item Group</th>
                <th class="part-number">Part Number</th>
                <th class="description">Description</th>
                <th class="quantity">Total Quantity</th>
              </tr>
            </thead>
            <tbody>
              ${data.summary.length > 0 
                ? data.summary.map((item, index) => `
                  <tr>
                    <td class="text-center">${index + 1}</td>
                    <td>${item.item_group_name || '—'}</td>
                    <td>${item.part_number || '—'}</td>
                    <td>${item.description && item.description.trim() ? item.description : '—'}</td>
                    <td class="text-right">${item.total_quantity}</td>
                  </tr>
                `).join('')
                : `<tr><td colspan="5" class="text-center" style="padding: 20px;">No items found.</td></tr>`
              }
            </tbody>
          </table>
        </div>

        <div class="summary">
          <div class="summary-row">
            <span class="summary-label">Total Items:</span>
            <span>${data.summary.length}</span>
          </div>
          <div class="summary-row">
            <span class="summary-label">Total Quantity:</span>
            <span>${data.summary.reduce((sum, item) => sum + item.total_quantity, 0)}</span>
          </div>
        </div>
      </body>
    </html>
  `;
}

function PersonItemsReportEditor({ data }: { data: PersonItemsReportData }) {
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const toggleExpand = (partNumber: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      if (next.has(partNumber)) {
        next.delete(partNumber);
      } else {
        next.add(partNumber);
      }
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Label className="text-lg font-semibold">
          Items Issued to: {data.personName}
        </Label>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Total Issues</div>
          <div className="text-xl font-bold">{data.summary.total_issues}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Unique Items</div>
          <div className="text-xl font-bold">{data.summary.total_items}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Total Issued</div>
          <div className="text-xl font-bold">{data.summary.total_issued}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Total Returned</div>
          <div className="text-xl font-bold text-green-600">{data.summary.total_returned}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Total Pending</div>
          <div className={`text-xl font-bold ${data.summary.total_pending > 0 ? "text-orange-600" : "text-green-600"}`}>
            {data.summary.total_pending}
          </div>
        </div>
      </div>

      {/* Items table */}
      <div className="rounded-md border">
        <div className="max-h-[600px] overflow-y-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-background z-10">
              <TableRow>
                <TableHead className="w-[50px]">S/N</TableHead>
                <TableHead>Part Number</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>UOM</TableHead>
                <TableHead>Project</TableHead>
                <TableHead className="text-right">Issued</TableHead>
                <TableHead className="text-right">Returned</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead>Serials</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.length > 0 ? (
                data.items.map((item, idx) => (
                  <Fragment key={`${item.part_number}-${idx}`}>
                    <TableRow
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => toggleExpand(item.part_number)}
                    >
                      <TableCell className="text-center">{idx + 1}</TableCell>
                      <TableCell className="font-medium">{item.part_number}</TableCell>
                      <TableCell>{item.description || "—"}</TableCell>
                      <TableCell>{item.uom || "—"}</TableCell>
                      <TableCell>{item.project_name || "—"}</TableCell>
                      <TableCell className="text-right">{item.total_issued}</TableCell>
                      <TableCell className="text-right">{item.total_returned}</TableCell>
                      <TableCell className="text-right">
                        {item.pending > 0 ? (
                          <span className="text-orange-600 font-medium">{item.pending}</span>
                        ) : (
                          <span className="text-green-600">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {item.serials.length > 0 ? (
                          <span className="text-xs text-muted-foreground">
                            {item.serials.length} serial(s)
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    </TableRow>
                    {expandedItems.has(item.part_number) && (
                      <TableRow>
                        <TableCell colSpan={9} className="bg-muted/30 p-3">
                          <div className="space-y-2">
                            <div className="text-xs font-semibold text-muted-foreground">
                              Issue History ({item.issues.length} issue{item.issues.length !== 1 ? "s" : ""})
                            </div>
                            <div className="rounded border">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead className="text-xs">Issue ID</TableHead>
                                    <TableHead className="text-xs">Date</TableHead>
                                    <TableHead className="text-xs text-right">Qty</TableHead>
                                    <TableHead className="text-xs text-right">Returned</TableHead>
                                    <TableHead className="text-xs">Status</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {item.issues.map((issue) => (
                                    <TableRow key={issue.temp_issue_id}>
                                      <TableCell className="text-xs">#{issue.temp_issue_id}</TableCell>
                                      <TableCell className="text-xs">
                                        {new Date(issue.issue_time).toLocaleDateString()}
                                      </TableCell>
                                      <TableCell className="text-xs text-right">{issue.quantity}</TableCell>
                                      <TableCell className="text-xs text-right">{issue.returned_quantity}</TableCell>
                                      <TableCell className="text-xs">
                                        <span
                                          className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium ${
                                            issue.status === "RETURNED"
                                              ? "bg-green-100 text-green-800"
                                              : "bg-blue-100 text-blue-800"
                                          }`}
                                        >
                                          {issue.status || "ISSUED"}
                                        </span>
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>
                            {item.serials.length > 0 && (
                              <div>
                                <div className="text-xs font-semibold text-muted-foreground mb-1">Serial Numbers</div>
                                <div className="flex flex-wrap gap-1">
                                  {item.serials.map((sn, si) => (
                                    <span key={si} className="text-xs bg-muted px-2 py-0.5 rounded">
                                      {sn}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                    No items found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

function generatePersonItemsReportHTML(data: PersonItemsReportData): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Person Items Report - ${data.personName}</title>
        <style>
          @media print {
            @page { margin: 1cm; size: A4; }
            body { margin: 0; padding: 0; }
            .no-print { display: none; }
          }
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: Arial, sans-serif; padding: 20px; color: #000; background: #fff; }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 25px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .company-info { flex: 1; }
          .company-logo img { max-height: 60px; width: auto; object-fit: contain; }
          .company-name { font-size: 14px; font-weight: bold; margin-bottom: 8px; }
          .company-address { font-size: 11px; line-height: 1.3; margin-bottom: 5px; }
          .company-contact { font-size: 11px; }
          .report-title { text-align: center; flex: 1; }
          .report-title h1 { font-size: 20px; font-weight: bold; margin: 0 0 8px 0; }
          .report-title .person-name { font-size: 16px; font-weight: bold; color: #333; }
          .print-date { text-align: right; font-size: 10px; color: #666; margin-bottom: 15px; }
          .summary-bar {
            display: flex;
            gap: 20px;
            margin-bottom: 20px;
            padding: 12px 15px;
            background: #f5f5f5;
            border: 1px solid #ddd;
            border-radius: 4px;
            font-size: 12px;
          }
          .summary-item strong { font-size: 14px; }
          .pending-highlight { color: #dc2626; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
          thead { background: #333; color: #fff; }
          th { padding: 8px 6px; text-align: left; font-weight: bold; border: 1px solid #000; }
          td { padding: 6px; border: 1px solid #000; vertical-align: top; }
          tbody tr:nth-child(even) { background: #f9f9f9; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .s-no { width: 35px; text-align: center; }
          .part-no { width: 110px; }
          .desc { width: 180px; }
          .uom-col { width: 50px; text-align: center; }
          .project-col { width: 100px; }
          .qty-col { width: 55px; text-align: right; }
          .serial-col { width: 140px; font-size: 10px; line-height: 1.5; }
          .pending-cell { color: #dc2626; font-weight: bold; }
          .returned-cell { color: #16a34a; }
          .issue-detail { margin-top: 5px; padding: 6px; background: #f9f9f9; border: 1px solid #e0e0e0; font-size: 10px; }
          .issue-detail-title { font-weight: bold; margin-bottom: 4px; }
          .issue-detail table { font-size: 10px; margin-top: 3px; }
          .issue-detail th { padding: 4px; font-size: 10px; background: #666; }
          .issue-detail td { padding: 3px 4px; }
          .signatures {
            display: flex;
            justify-content: space-between;
            margin-top: 50px;
            padding-top: 20px;
          }
          .signature-box { width: 250px; text-align: center; }
          .signature-box h4 { margin: 0 0 50px 0; font-size: 12px; font-weight: bold; border-bottom: 1px solid #000; padding-bottom: 5px; }
          .signature-line { height: 50px; border-bottom: 1px solid #000; margin-bottom: 5px; }
          .signature-label { font-size: 11px; color: #666; margin-top: 5px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="company-info">
            <div class="company-logo"><img src="/cns_logo.png" alt="CNS Logo" /></div>
            <div class="company-name">CNS ENGINEERING</div>
            <div class="company-address">70-A, XX Commercial Area, Phase III,<br>Defence Housing Authority Lahore- Pakistan.</div>
            <div class="company-contact">Tel: +92 42 32560257 Fax: +92 42 32560258<br>E-mail: Info@cnse.com.pk</div>
          </div>
          <div class="report-title">
            <h1>Item-wise Issue Report</h1>
            <div class="person-name">${data.personName}</div>
          </div>
        </div>

        <div class="print-date">Printed: ${new Date().toLocaleDateString("en-GB")} ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</div>

        <div class="summary-bar">
          <div class="summary-item">Total Issues: <strong>${data.summary.total_issues}</strong></div>
          <div class="summary-item">Unique Items: <strong>${data.summary.total_items}</strong></div>
          <div class="summary-item">Total Issued: <strong>${data.summary.total_issued}</strong></div>
          <div class="summary-item">Total Returned: <strong>${data.summary.total_returned}</strong></div>
          <div class="summary-item">Total Pending: <strong class="${data.summary.total_pending > 0 ? "pending-highlight" : ""}">${data.summary.total_pending}</strong></div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="s-no">S/N</th>
              <th class="part-no">Part Number</th>
              <th class="desc">Description</th>
              <th class="uom-col">UoM</th>
              <th class="project-col">Project</th>
              <th class="qty-col">Issued</th>
              <th class="qty-col">Returned</th>
              <th class="qty-col">Pending</th>
              <th class="serial-col">Serial Numbers</th>
            </tr>
          </thead>
          <tbody>
            ${data.items.length > 0
              ? data.items.map((item, index) => `
                <tr>
                  <td class="text-center">${index + 1}</td>
                  <td>${item.part_number}</td>
                  <td>${item.description || "—"}</td>
                  <td class="text-center">${item.uom || "Nos"}</td>
                  <td>${item.project_name || "—"}</td>
                  <td class="text-right">${item.total_issued}</td>
                  <td class="text-right returned-cell">${item.total_returned}</td>
                  <td class="text-right ${item.pending > 0 ? "pending-cell" : "returned-cell"}">${item.pending}</td>
                  <td class="serial-col">${item.serials.length > 0 ? item.serials.join("<br>") : "—"}</td>
                </tr>
              `).join("")
              : `<tr><td colspan="9" class="text-center" style="padding: 20px;">No items found.</td></tr>`
            }
          </tbody>
        </table>

        <div class="signatures">
          <div class="signature-box">
            <h4>Prepared By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Authorized Signature</div>
          </div>
          <div class="signature-box">
            <h4>Acknowledged By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Signature & Date</div>
          </div>
        </div>
      </body>
    </html>
  `;
}

function PendingReturnsEditor({ data }: { data: PendingReturnsData }) {
  const [expandedPersons, setExpandedPersons] = useState<Set<string>>(new Set(
    data.persons.map((p) => p.issued_to)
  ));

  const togglePerson = (name: string) => {
    setExpandedPersons((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Label className="text-lg font-semibold">Pending Returns</Label>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setExpandedPersons(new Set(data.persons.map((p) => p.issued_to)))}
          >
            Expand All
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setExpandedPersons(new Set())}
          >
            Collapse All
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Persons</div>
          <div className="text-xl font-bold">{data.summary.total_persons}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Items Pending</div>
          <div className="text-xl font-bold">{data.summary.total_items}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Total Pending Qty</div>
          <div className="text-xl font-bold text-orange-600">{data.summary.total_pending_qty}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Overdue Items</div>
          <div className={`text-xl font-bold ${data.summary.total_overdue_items > 0 ? "text-red-600" : "text-green-600"}`}>
            {data.summary.total_overdue_items}
          </div>
        </div>
      </div>

      {/* Person sections */}
      <div className="space-y-3">
        {data.persons.map((person) => (
          <div key={person.issued_to} className="rounded-lg border overflow-hidden">
            <button
              type="button"
              className="w-full flex items-center justify-between px-4 py-3 bg-muted/50 hover:bg-muted transition-colors text-left"
              onClick={() => togglePerson(person.issued_to)}
            >
              <div className="flex items-center gap-3">
                <span className="font-semibold">{person.issued_to}</span>
                <span className="text-xs text-muted-foreground">
                  {person.items.length} item{person.items.length !== 1 ? "s" : ""}
                </span>
              </div>
              <span className="text-sm font-medium text-orange-600">
                {person.total_pending} pending
              </span>
            </button>

            {expandedPersons.has(person.issued_to) && (
              <div className="max-h-[400px] overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-background z-10">
                    <TableRow>
                      <TableHead className="w-[50px]">S/N</TableHead>
                      <TableHead>Part Number</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Project</TableHead>
                      <TableHead className="text-right">Issued</TableHead>
                      <TableHead className="text-right">Returned</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead>Issue Date</TableHead>
                      <TableHead>Expected Return</TableHead>
                      <TableHead>Serials</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {person.items.map((item, idx) => (
                      <TableRow key={`${item.temp_issue_id}-${item.part_number}`} className={item.is_overdue ? "bg-red-50 dark:bg-red-950/20" : ""}>
                        <TableCell className="text-center text-sm">{idx + 1}</TableCell>
                        <TableCell className="font-medium text-sm">{item.part_number}</TableCell>
                        <TableCell className="text-sm">{item.description || "—"}</TableCell>
                        <TableCell className="text-sm">{item.project_name || "—"}</TableCell>
                        <TableCell className="text-right text-sm">{item.total_issued}</TableCell>
                        <TableCell className="text-right text-sm">{item.total_returned}</TableCell>
                        <TableCell className="text-right text-sm">
                          <span className="text-orange-600 font-medium">{item.pending}</span>
                        </TableCell>
                        <TableCell className="text-sm">
                          {item.issue_time ? new Date(item.issue_time).toLocaleDateString() : "—"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {item.expected_return_date ? (
                            <span className={item.is_overdue ? "text-red-600 font-medium" : ""}>
                              {new Date(item.expected_return_date).toLocaleDateString()}
                              {item.is_overdue && " (Overdue)"}
                            </span>
                          ) : "—"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {item.serials.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {item.serials.map((sn, si) => (
                                <span key={si} className="text-xs bg-muted px-1.5 py-0.5 rounded">{sn}</span>
                              ))}
                            </div>
                          ) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function generatePendingReturnsHTML(data: PendingReturnsData): string {
  const personBlocks = data.persons.map((person) => {
    const rows = person.items.map((item, idx) => `
      <tr class="${item.is_overdue ? 'overdue-row' : ''}">
        <td class="text-center">${idx + 1}</td>
        <td>${item.part_number}</td>
        <td>${item.description || "—"}</td>
        <td>${item.project_name || "—"}</td>
        <td class="text-right">${item.total_issued}</td>
        <td class="text-right">${item.total_returned}</td>
        <td class="text-right pending-cell">${item.pending}</td>
        <td>${item.issue_time ? new Date(item.issue_time).toLocaleDateString("en-GB") : "—"}</td>
        <td class="${item.is_overdue ? 'overdue-cell' : ''}">${item.expected_return_date ? new Date(item.expected_return_date).toLocaleDateString("en-GB") : "—"}${item.is_overdue ? " (Overdue)" : ""}</td>
        <td class="serial-col">${item.serials.length > 0 ? item.serials.join(", ") : "—"}</td>
      </tr>
    `).join("");

    return `
      <div class="person-section">
        <div class="person-header">
          <span class="person-name">${person.issued_to}</span>
          <span class="person-pending">${person.total_pending} pending</span>
        </div>
        <table>
          <thead>
            <tr>
              <th class="s-no">S/N</th>
              <th class="part-no">Part Number</th>
              <th class="desc">Description</th>
              <th class="project-col">Project</th>
              <th class="qty-col">Issued</th>
              <th class="qty-col">Returned</th>
              <th class="qty-col">Pending</th>
              <th class="date-col">Issue Date</th>
              <th class="date-col">Expected Return</th>
              <th class="serial-col">Serials</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }).join("");

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Pending Returns Report</title>
        <style>
          @media print {
            @page { margin: 1cm; size: A4 landscape; }
            body { margin: 0; padding: 0; }
            .no-print { display: none; }
            .person-section { page-break-inside: avoid; }
          }
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: Arial, sans-serif; padding: 20px; color: #000; background: #fff; }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 25px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .company-info { flex: 1; }
          .company-logo img { max-height: 60px; width: auto; object-fit: contain; }
          .company-name { font-size: 14px; font-weight: bold; margin-bottom: 8px; }
          .company-address { font-size: 11px; line-height: 1.3; margin-bottom: 5px; }
          .company-contact { font-size: 11px; }
          .report-title { text-align: center; flex: 1; }
          .report-title h1 { font-size: 20px; font-weight: bold; margin: 0 0 5px 0; }
          .report-title .subtitle { font-size: 12px; color: #666; }
          .print-date { text-align: right; font-size: 10px; color: #666; margin-bottom: 15px; }
          .summary-bar {
            display: flex;
            gap: 25px;
            margin-bottom: 25px;
            padding: 12px 15px;
            background: #f5f5f5;
            border: 1px solid #ddd;
            border-radius: 4px;
            font-size: 12px;
          }
          .summary-item strong { font-size: 14px; }
          .overdue-highlight { color: #dc2626; }
          .person-section { margin-bottom: 25px; }
          .person-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 12px;
            background: #333;
            color: #fff;
            font-size: 13px;
            border-radius: 4px 4px 0 0;
          }
          .person-name { font-weight: bold; font-size: 14px; }
          .person-pending { font-size: 12px; color: #fbbf24; }
          table { width: 100%; border-collapse: collapse; font-size: 10px; }
          th { padding: 6px 4px; text-align: left; font-weight: bold; border: 1px solid #000; background: #f0f0f0; font-size: 10px; }
          td { padding: 5px 4px; border: 1px solid #000; vertical-align: top; }
          tbody tr:nth-child(even) { background: #f9f9f9; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .s-no { width: 30px; text-align: center; }
          .part-no { width: 100px; }
          .desc { width: 150px; }
          .project-col { width: 80px; }
          .qty-col { width: 45px; text-align: right; }
          .date-col { width: 85px; }
          .serial-col { width: 100px; font-size: 9px; }
          .pending-cell { color: #dc2626; font-weight: bold; }
          .overdue-row { background: #fef2f2 !important; }
          .overdue-cell { color: #dc2626; font-weight: bold; }
          .signatures {
            display: flex;
            justify-content: space-between;
            margin-top: 50px;
            padding-top: 20px;
          }
          .signature-box { width: 250px; text-align: center; }
          .signature-box h4 { margin: 0 0 50px 0; font-size: 12px; font-weight: bold; border-bottom: 1px solid #000; padding-bottom: 5px; }
          .signature-line { height: 50px; border-bottom: 1px solid #000; margin-bottom: 5px; }
          .signature-label { font-size: 11px; color: #666; margin-top: 5px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="company-info">
            <div class="company-logo"><img src="/cns_logo.png" alt="CNS Logo" /></div>
            <div class="company-name">CNS ENGINEERING</div>
            <div class="company-address">70-A, XX Commercial Area, Phase III,<br>Defence Housing Authority Lahore- Pakistan.</div>
            <div class="company-contact">Tel: +92 42 32560257 Fax: +92 42 32560258<br>E-mail: Info@cnse.com.pk</div>
          </div>
          <div class="report-title">
            <h1>Pending Returns Report</h1>
            <div class="subtitle">Items not yet returned from temporary issues</div>
          </div>
        </div>

        <div class="print-date">Printed: ${new Date().toLocaleDateString("en-GB")} ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</div>

        <div class="summary-bar">
          <div class="summary-item">Persons: <strong>${data.summary.total_persons}</strong></div>
          <div class="summary-item">Items Pending: <strong>${data.summary.total_items}</strong></div>
          <div class="summary-item">Total Pending Qty: <strong>${data.summary.total_pending_qty}</strong></div>
          <div class="summary-item">Overdue Items: <strong class="${data.summary.total_overdue_items > 0 ? "overdue-highlight" : ""}">${data.summary.total_overdue_items}</strong></div>
        </div>

        ${personBlocks}

        <div class="signatures">
          <div class="signature-box">
            <h4>Prepared By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Authorized Signature</div>
          </div>
          <div class="signature-box">
            <h4>Reviewed By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Signature & Date</div>
          </div>
        </div>
      </body>
    </html>
  `;
}

function ItemPendingReportEditor({ data }: { data: ItemPendingReportData }) {
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const toggleItem = (key: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <Label className="text-lg font-semibold">Item-wise Pending Returns</Label>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Unique Items</div>
          <div className="text-xl font-bold">{data.summary.total_unique_items}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Total Pending Qty</div>
          <div className="text-xl font-bold text-orange-600">{data.summary.total_pending_qty}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Persons Holding</div>
          <div className="text-xl font-bold">{data.summary.total_holders}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Overdue Entries</div>
          <div className={`text-xl font-bold ${data.summary.total_overdue > 0 ? "text-red-600" : "text-green-600"}`}>
            {data.summary.total_overdue}
          </div>
        </div>
      </div>

      <div className="rounded-md border">
        <div className="max-h-[600px] overflow-y-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-background z-10">
              <TableRow>
                <TableHead className="w-[50px]">S/N</TableHead>
                <TableHead>Part Number</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>UOM</TableHead>
                <TableHead>Project</TableHead>
                <TableHead className="text-right">Issued</TableHead>
                <TableHead className="text-right">Returned</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead>Held By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((item, idx) => {
                const key = `${item.part_number}__${item.project_name}`;
                return (
                  <Fragment key={key}>
                    <TableRow
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => toggleItem(key)}
                    >
                      <TableCell className="text-center">{idx + 1}</TableCell>
                      <TableCell className="font-medium">{item.part_number}</TableCell>
                      <TableCell>{item.description || "—"}</TableCell>
                      <TableCell>{item.uom || "—"}</TableCell>
                      <TableCell>{item.project_name || "—"}</TableCell>
                      <TableCell className="text-right">{item.total_issued}</TableCell>
                      <TableCell className="text-right">{item.total_returned}</TableCell>
                      <TableCell className="text-right">
                        <span className="text-orange-600 font-medium">{item.total_pending}</span>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground">
                          {item.holders.length} person{item.holders.length !== 1 ? "s" : ""}
                        </span>
                      </TableCell>
                    </TableRow>
                    {expandedItems.has(key) && (
                      <TableRow>
                        <TableCell colSpan={9} className="bg-muted/30 p-3">
                          <div className="text-xs font-semibold text-muted-foreground mb-2">
                            Holders ({item.holders.length})
                          </div>
                          <div className="rounded border">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead className="text-xs">Person</TableHead>
                                  <TableHead className="text-xs">Issue #</TableHead>
                                  <TableHead className="text-xs">Issue Date</TableHead>
                                  <TableHead className="text-xs">Expected Return</TableHead>
                                  <TableHead className="text-xs text-right">Qty</TableHead>
                                  <TableHead className="text-xs text-right">Returned</TableHead>
                                  <TableHead className="text-xs text-right">Pending</TableHead>
                                  <TableHead className="text-xs">Serials</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {item.holders.map((h) => (
                                  <TableRow key={`${h.temp_issue_id}-${h.issued_to}`} className={h.is_overdue ? "bg-red-50 dark:bg-red-950/20" : ""}>
                                    <TableCell className="text-xs font-medium">{h.issued_to}</TableCell>
                                    <TableCell className="text-xs">#{h.temp_issue_id}</TableCell>
                                    <TableCell className="text-xs">{new Date(h.issue_time).toLocaleDateString()}</TableCell>
                                    <TableCell className="text-xs">
                                      {h.expected_return_date ? (
                                        <span className={h.is_overdue ? "text-red-600 font-medium" : ""}>
                                          {new Date(h.expected_return_date).toLocaleDateString()}
                                          {h.is_overdue && " (Overdue)"}
                                        </span>
                                      ) : "—"}
                                    </TableCell>
                                    <TableCell className="text-xs text-right">{h.quantity}</TableCell>
                                    <TableCell className="text-xs text-right">{h.returned_quantity}</TableCell>
                                    <TableCell className="text-xs text-right">
                                      <span className="text-orange-600 font-medium">{h.pending}</span>
                                    </TableCell>
                                    <TableCell className="text-xs">
                                      {h.serials.length > 0 ? (
                                        <div className="flex flex-wrap gap-1">
                                          {h.serials.map((sn, si) => (
                                            <span key={si} className="bg-muted px-1.5 py-0.5 rounded text-xs">{sn}</span>
                                          ))}
                                        </div>
                                      ) : "—"}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

function generateItemPendingReportHTML(data: ItemPendingReportData): string {
  const itemBlocks = data.items.map((item, idx) => {
    const holderRows = item.holders.map((h) => `
      <tr class="${h.is_overdue ? 'overdue-row' : ''}">
        <td>${h.issued_to}</td>
        <td>#${h.temp_issue_id}</td>
        <td>${new Date(h.issue_time).toLocaleDateString("en-GB")}</td>
        <td class="${h.is_overdue ? 'overdue-cell' : ''}">${h.expected_return_date ? new Date(h.expected_return_date).toLocaleDateString("en-GB") : "—"}${h.is_overdue ? " (Overdue)" : ""}</td>
        <td class="text-right">${h.quantity}</td>
        <td class="text-right">${h.returned_quantity}</td>
        <td class="text-right pending-cell">${h.pending}</td>
        <td class="serial-col">${h.serials.length > 0 ? h.serials.join(", ") : "—"}</td>
      </tr>
    `).join("");

    return `
      <tr class="item-row">
        <td class="text-center">${idx + 1}</td>
        <td class="font-bold">${item.part_number}</td>
        <td>${item.description || "—"}</td>
        <td class="text-center">${item.uom || "Nos"}</td>
        <td>${item.project_name || "—"}</td>
        <td class="text-right">${item.total_issued}</td>
        <td class="text-right">${item.total_returned}</td>
        <td class="text-right pending-cell">${item.total_pending}</td>
      </tr>
      <tr>
        <td colspan="8" class="holder-section">
          <table class="holder-table">
            <thead>
              <tr>
                <th>Held By</th>
                <th>Issue #</th>
                <th>Issue Date</th>
                <th>Expected Return</th>
                <th class="text-right">Qty</th>
                <th class="text-right">Ret.</th>
                <th class="text-right">Pend.</th>
                <th>Serials</th>
              </tr>
            </thead>
            <tbody>
              ${holderRows}
            </tbody>
          </table>
        </td>
      </tr>
    `;
  }).join("");

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Item-wise Pending Returns Report</title>
        <style>
          @media print {
            @page { margin: 1cm; size: A4 landscape; }
            body { margin: 0; padding: 0; }
            .no-print { display: none; }
          }
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: Arial, sans-serif; padding: 20px; color: #000; background: #fff; }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 25px;
            border-bottom: 2px solid #000;
            padding-bottom: 15px;
          }
          .company-info { flex: 1; }
          .company-logo img { max-height: 60px; width: auto; object-fit: contain; }
          .company-name { font-size: 14px; font-weight: bold; margin-bottom: 8px; }
          .company-address { font-size: 11px; line-height: 1.3; margin-bottom: 5px; }
          .company-contact { font-size: 11px; }
          .report-title { text-align: center; flex: 1; }
          .report-title h1 { font-size: 20px; font-weight: bold; margin: 0 0 5px 0; }
          .report-title .subtitle { font-size: 12px; color: #666; }
          .print-date { text-align: right; font-size: 10px; color: #666; margin-bottom: 15px; }
          .summary-bar {
            display: flex;
            gap: 25px;
            margin-bottom: 25px;
            padding: 12px 15px;
            background: #f5f5f5;
            border: 1px solid #ddd;
            border-radius: 4px;
            font-size: 12px;
          }
          .summary-item strong { font-size: 14px; }
          .overdue-highlight { color: #dc2626; }
          table.main-table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 30px; }
          table.main-table > thead { background: #333; color: #fff; }
          table.main-table > thead th { padding: 8px 6px; text-align: left; font-weight: bold; border: 1px solid #000; }
          table.main-table > tbody > tr.item-row > td { padding: 8px 6px; border: 1px solid #000; border-bottom: none; background: #f0f0f0; font-weight: bold; }
          .holder-section { padding: 0 0 10px 0; border: 1px solid #000; border-top: none; }
          .holder-table { width: 95%; margin: 8px auto; border-collapse: collapse; font-size: 10px; }
          .holder-table thead { background: #666; color: #fff; }
          .holder-table th { padding: 5px 4px; text-align: left; border: 1px solid #999; font-size: 9px; }
          .holder-table td { padding: 4px; border: 1px solid #ccc; vertical-align: top; }
          .holder-table tbody tr:nth-child(even) { background: #f9f9f9; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .font-bold { font-weight: bold; }
          .pending-cell { color: #dc2626; font-weight: bold; }
          .overdue-row { background: #fef2f2 !important; }
          .overdue-cell { color: #dc2626; font-weight: bold; }
          .serial-col { font-size: 9px; }
          .signatures {
            display: flex;
            justify-content: space-between;
            margin-top: 50px;
            padding-top: 20px;
          }
          .signature-box { width: 250px; text-align: center; }
          .signature-box h4 { margin: 0 0 50px 0; font-size: 12px; font-weight: bold; border-bottom: 1px solid #000; padding-bottom: 5px; }
          .signature-line { height: 50px; border-bottom: 1px solid #000; margin-bottom: 5px; }
          .signature-label { font-size: 11px; color: #666; margin-top: 5px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="company-info">
            <div class="company-logo"><img src="/cns_logo.png" alt="CNS Logo" /></div>
            <div class="company-name">CNS ENGINEERING</div>
            <div class="company-address">70-A, XX Commercial Area, Phase III,<br>Defence Housing Authority Lahore- Pakistan.</div>
            <div class="company-contact">Tel: +92 42 32560257 Fax: +92 42 32560258<br>E-mail: Info@cnse.com.pk</div>
          </div>
          <div class="report-title">
            <h1>Item-wise Pending Returns</h1>
            <div class="subtitle">Items not yet returned, grouped by part number</div>
          </div>
        </div>

        <div class="print-date">Printed: ${new Date().toLocaleDateString("en-GB")} ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</div>

        <div class="summary-bar">
          <div class="summary-item">Unique Items: <strong>${data.summary.total_unique_items}</strong></div>
          <div class="summary-item">Total Pending Qty: <strong>${data.summary.total_pending_qty}</strong></div>
          <div class="summary-item">Persons Holding: <strong>${data.summary.total_holders}</strong></div>
          <div class="summary-item">Overdue Entries: <strong class="${data.summary.total_overdue > 0 ? "overdue-highlight" : ""}">${data.summary.total_overdue}</strong></div>
        </div>

        <table class="main-table">
          <thead>
            <tr>
              <th style="width:35px;text-align:center">S/N</th>
              <th style="width:110px">Part Number</th>
              <th>Description</th>
              <th style="width:50px;text-align:center">UoM</th>
              <th style="width:90px">Project</th>
              <th style="width:50px;text-align:right">Issued</th>
              <th style="width:50px;text-align:right">Returned</th>
              <th style="width:50px;text-align:right">Pending</th>
            </tr>
          </thead>
          <tbody>
            ${itemBlocks}
          </tbody>
        </table>

        <div class="signatures">
          <div class="signature-box">
            <h4>Prepared By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Authorized Signature</div>
          </div>
          <div class="signature-box">
            <h4>Reviewed By</h4>
            <div class="signature-line"></div>
            <div class="signature-label">Signature & Date</div>
          </div>
        </div>
      </body>
    </html>
  `;
}
