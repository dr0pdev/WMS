"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/client";
import { Printer, Search, FileText, Package, User, RefreshCw } from "lucide-react";
import { toast } from "sonner";

type SupabaseClient = ReturnType<typeof createClient>;
type DocumentType = "receipt" | "issue" | "temp_issue" | "item" | "vendor";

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

export function PrintEditor() {
  const [documentType, setDocumentType] = useState<DocumentType>("receipt");
  const [recordId, setRecordId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);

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
      }
    };

    loadOptions();
    setRecordId("");
    setDataLoaded(false);
  }, [documentType]);

  const fetchRecord = async () => {
    if (!recordId) {
      toast.error("Please select a record ID");
      return;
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
    type HeaderDataRaw = {
      receipt_id: number;
      created_at: string;
      po_number: string | null;
      po_type: string | null;
      project_code: string | null;
      vendor_id: string | null;
      igp_number: string | null;
      so_number: string | null;
      notes: string | null;
      projects?: { project_name: string } | { project_name: string }[] | null;
      vendors?: { vendor_name: string } | { vendor_name: string }[] | null;
    };
    
    const rawHeader = headerData as unknown as HeaderDataRaw;
    const normalizedHeader: ReceiptData['header'] = {
      receipt_id: rawHeader.receipt_id,
      created_at: rawHeader.created_at,
      po_number: rawHeader.po_number,
      po_type: rawHeader.po_type,
      project_code: rawHeader.project_code,
      vendor_id: rawHeader.vendor_id,
      igp_number: rawHeader.igp_number,
      so_number: rawHeader.so_number,
      notes: rawHeader.notes,
      projects: Array.isArray(rawHeader.projects) ? rawHeader.projects[0] : rawHeader.projects,
      vendors: Array.isArray(rawHeader.vendors) ? rawHeader.vendors[0] : rawHeader.vendors,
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

    type IssueLineRaw = { 
      issue_line_id: number; 
      item_id: number; 
      quantity: number; 
      items?: { part_number: string; description: string; uom: string } | { part_number: string; description: string; uom: string }[] | null;
    };
    type SerialDataRaw = { 
      issue_line_id: number; 
      item_serials: { serial_id: number; serial_number: string } | { serial_id: number; serial_number: string }[] | null;
    };
    
    const lineIds = ((linesData || []) as IssueLineRaw[]).map((l) => l.issue_line_id);
    let serialsData: SerialDataRaw[] = [];
    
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
      
      serialsData = (serials || []) as SerialDataRaw[];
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

    const lines = ((linesData || []) as IssueLineRaw[]).map((line) => {
      const items = Array.isArray(line.items) ? line.items[0] : line.items;
      return {
        issue_line_id: line.issue_line_id,
        item_id: line.item_id,
        part_number: items?.part_number || "",
        quantity: line.quantity,
        description: items?.description || null,
        uom: items?.uom || null,
        serials: serialsByLineId[line.issue_line_id] || [],
        igp_numbers: [] as string[]
      };
    });

    // Normalize header data - Supabase returns arrays for relations, we need single objects
    type IssueHeaderDataRaw = {
      issue_id: number;
      issue_date: string;
      project_code: string | null;
      ogp_number: string | null;
      dc_number: string | null;
      so_number: string | null;
      notes: string | null;
      projects?: { project_name: string } | { project_name: string }[] | null;
    };
    
    const rawIssueHeader = headerData as unknown as IssueHeaderDataRaw;
    const normalizedHeader: IssueData['header'] = {
      issue_id: rawIssueHeader.issue_id,
      issue_date: rawIssueHeader.issue_date,
      project_code: rawIssueHeader.project_code,
      ogp_number: rawIssueHeader.ogp_number,
      dc_number: rawIssueHeader.dc_number,
      so_number: rawIssueHeader.so_number,
      notes: rawIssueHeader.notes,
      projects: Array.isArray(rawIssueHeader.projects) ? rawIssueHeader.projects[0] : rawIssueHeader.projects,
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

    const projectCode = linesData && linesData.length > 0 ? linesData[0].project_code : null;
    let projectName: string | null = null;
    
    if (projectCode) {
      const { data: projectData } = await supabase
        .from("projects")
        .select("project_name")
        .eq("project_code", projectCode)
        .maybeSingle();
      projectName = projectData?.project_name || null;
    }

    type TempIssueLine = { temp_issue_line_id: number; part_number: string; project_code: number | null; quantity: number | null; returned_quantity: number | null };
    type TempItemData = { part_number: string; description: string | null; uom: string | null };
    
    const partNumbers = Array.from(new Set(((linesData || []) as TempIssueLine[]).map((l) => l.part_number)));
    const itemDetails: Record<string, { description: string | null; uom: string | null }> = {};
    
    if (partNumbers.length > 0 && projectCode) {
      const { data: itemsData } = await supabase
        .from("items")
        .select("part_number, description, uom")
        .in("part_number", partNumbers)
        .eq("project_code", projectCode);
      
      ((itemsData || []) as TempItemData[]).forEach((item) => {
        itemDetails[item.part_number] = {
          description: item.description,
          uom: item.uom,
        };
      });
    }

    const lines = ((linesData || []) as TempIssueLine[]).map((line) => ({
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

    const itemGroup = Array.isArray(itemData.item_groups) ? itemData.item_groups[0] : itemData.item_groups;
    const project = Array.isArray(itemData.projects) ? itemData.projects[0] : itemData.projects;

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

    type ReceiptLineWithHeader = {
      receipt_id: number;
      quantity: number | null;
      receipt_headers: {
        created_at: string;
        po_number: string | null;
        igp_number: string | null;
        vendors?: { vendor_name: string } | { vendor_name: string }[] | null;
      } | {
        created_at: string;
        po_number: string | null;
        igp_number: string | null;
        vendors?: { vendor_name: string } | { vendor_name: string }[] | null;
      }[] | null;
    };
    
    const receipts = ((receiptData || []) as ReceiptLineWithHeader[]).map((r) => {
      const header = Array.isArray(r.receipt_headers) ? r.receipt_headers[0] : r.receipt_headers;
      const vendor = Array.isArray(header?.vendors) ? header.vendors[0] : header?.vendors;
      return {
        receipt_id: r.receipt_id,
        receipt_date: header?.created_at || "",
        po_number: header?.po_number || null,
        igp_number: header?.igp_number || null,
        quantity: r.quantity || 0,
        vendor_name: vendor?.vendor_name || null,
      };
    });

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

    type IssueLineWithHeader = {
      issue_id: number;
      quantity: number | null;
      issues_headers: {
        issue_date: string;
        ogp_number: string | null;
        dc_number: string | null;
        projects?: { project_name: string } | { project_name: string }[] | null;
      } | {
        issue_date: string;
        ogp_number: string | null;
        dc_number: string | null;
        projects?: { project_name: string } | { project_name: string }[] | null;
      }[] | null;
    };
    
    const issues = ((issueData || []) as IssueLineWithHeader[]).map((i) => {
      const header = Array.isArray(i.issues_headers) ? i.issues_headers[0] : i.issues_headers;
      const project = Array.isArray(header?.projects) ? header.projects[0] : header?.projects;
      return {
        issue_id: i.issue_id,
        issue_date: header?.issue_date || "",
        ogp_number: header?.ogp_number || null,
        dc_number: header?.dc_number || null,
        quantity: i.quantity || 0,
        project_name: project?.project_name || null,
      };
    });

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

    type ReceiptHeader = { receipt_id: number; igp_number: string | null; po_number: string | null };
    type ReceiptLine = { receipt_line_id: number; receipt_id: number; item_id: number; quantity: number };
    type Item = { id: number; part_number: string; description: string };

    const receiptIds = ((receipts || []) as ReceiptHeader[]).map((r) => r.receipt_id);
    const receiptIdToIgp: Record<number, string | null> = Object.fromEntries(
      ((receipts || []) as ReceiptHeader[]).map((r) => [r.receipt_id, r.igp_number])
    );
    const receiptIdToPo: Record<number, string | null> = Object.fromEntries(
      ((receipts || []) as ReceiptHeader[]).map((r) => [r.receipt_id, r.po_number])
    );

    const { data: receiptLines } = await supabase
      .from("receipt_lines")
      .select("receipt_line_id, receipt_id, item_id, quantity")
      .in("receipt_id", receiptIds)
      .order("receipt_id", { ascending: false });

    const itemIds = Array.from(new Set(((receiptLines || []) as ReceiptLine[]).map((rl) => rl.item_id)));
    
    const { data: items } = await supabase
      .from("items")
      .select("id, part_number, description")
      .in("id", itemIds);

    const itemIdToData: Record<number, { part_number: string; description: string }> = Object.fromEntries(
      ((items || []) as Item[]).map((item) => [item.id, { part_number: item.part_number, description: item.description }])
    );

    const vendorItems = ((receiptLines || []) as ReceiptLine[])
      .map((rl) => {
        const itemData = itemIdToData[rl.item_id];
        if (!itemData) return null;
        return {
          receipt_line_id: rl.receipt_line_id,
          part_number: itemData.part_number,
          description: itemData.description,
          quantity: rl.quantity,
          po_number: receiptIdToPo[rl.receipt_id] || null,
          igp_number: receiptIdToIgp[rl.receipt_id] || null,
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
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      throw new Error('Unable to open print tab - popup may be blocked');
    }

    const printHTML = generateReceiptHTML(data);
    printWindow.document.write(printHTML);
    printWindow.document.close();
    
    let printTriggered = false;
    const triggerPrint = () => {
      if (printTriggered) return;
      printTriggered = true;
      printWindow.focus();
      printWindow.print();
    };
    
    printWindow.onload = () => setTimeout(triggerPrint, 100);
    setTimeout(triggerPrint, 500);
  };

  const printIssueWithCustomData = (data: IssueData) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Unable to open print tab - popup may be blocked');
      return;
    }

    const printHTML = generateIssueHTML(data);
    printWindow.document.write(printHTML);
    printWindow.document.close();
    
    let printTriggered = false;
    const triggerPrint = () => {
      if (printTriggered) return;
      printTriggered = true;
      printWindow.focus();
      printWindow.print();
    };
    
    printWindow.onload = () => setTimeout(triggerPrint, 100);
    setTimeout(triggerPrint, 500);
  };

  const printTempIssueWithCustomData = (data: TempIssueData) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Unable to open print tab - popup may be blocked');
      return;
    }

    const printHTML = generateTempIssueHTML(data);
    printWindow.document.write(printHTML);
    printWindow.document.close();
    
    let printTriggered = false;
    const triggerPrint = () => {
      if (printTriggered) return;
      printTriggered = true;
      printWindow.focus();
      printWindow.print();
    };
    
    printWindow.onload = () => setTimeout(triggerPrint, 100);
    setTimeout(triggerPrint, 500);
  };

  const printItemWithCustomData = (data: ItemData) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      throw new Error('Unable to open print tab - popup may be blocked');
    }

    const printHTML = generateItemHTML(data);
    printWindow.document.write(printHTML);
    printWindow.document.close();
    
    let printTriggered = false;
    const triggerPrint = () => {
      if (printTriggered) return;
      printTriggered = true;
      printWindow.focus();
      printWindow.print();
    };
    
    printWindow.onload = () => setTimeout(triggerPrint, 100);
    setTimeout(triggerPrint, 500);
  };

  const printVendorWithCustomData = (data: VendorData) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Unable to open print tab - popup may be blocked');
      return;
    }

    const printHTML = generateVendorHTML(data);
    printWindow.document.write(printHTML);
    printWindow.document.close();
    
    let printTriggered = false;
    const triggerPrint = () => {
      if (printTriggered) return;
      printTriggered = true;
      printWindow.focus();
      printWindow.print();
    };
    
    printWindow.onload = () => setTimeout(triggerPrint, 100);
    setTimeout(triggerPrint, 500);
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
              </SelectContent>
            </Select>
          </div>

          {/* Record Selection */}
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
          <Label>Project Code</Label>
          <Input
            value={data.header.project_code || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, project_code: e.target.value || null } })}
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

function IssueEditor({ data, onChange }: { data: IssueData; onChange: (data: IssueData) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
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
            onChange={(e) => onChange({ ...data, header: { ...data.header, dc_number: e.target.value || null } })}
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
          <Label>Project Code</Label>
          <Input
            value={data.header.project_code || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, project_code: e.target.value || null } })}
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
        <div>
          <Label>Project Code</Label>
          <Input
            value={data.header.project_code || ""}
            onChange={(e) => onChange({ ...data, header: { ...data.header, project_code: e.target.value ? Number(e.target.value) : null } })}
            type="number"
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
            <label>Project:</label>
            <span>${data.header.projects?.project_name || data.header.project_code || '—'}</span>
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
                      ? line.serials.map(s => s.serial_number).join('<br>')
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
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 5px;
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
          .challan-details {
            display: flex;
            gap: 30px;
            margin: 20px 0;
            font-size: 12px;
          }
          .challan-details div {
            display: flex;
            flex-direction: column;
          }
          .challan-details label {
            font-weight: bold;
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
          .serial-no { width: 120px; }
          .igp-no { width: 120px; }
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
          <div class="company-info">
            <div class="company-logo">CNS</div>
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
            <h1>Delivery Challan</h1>
            <div class="recipient-info">
              ${data.header.projects?.project_name || 'N/A'}<br>
              ${data.header.project_code || 'N/A'}
            </div>
          </div>
        </div>
        
        <div class="challan-details">
          <div>
            <label>Date:</label>
            <span>${new Date(data.header.issue_date).toLocaleDateString('en-GB')}</span>
          </div>
          <div>
            <label>DC NO:</label>
            <span>${data.header.dc_number || '—'}</span>
          </div>
          <div>
            <label>OGP</label>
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
              <th class="s-no">S/N</th>
              <th class="noun">Description</th>
              <th class="part-no">Part No</th>
              <th class="serial-no">Serial No</th>
              <th class="igp-no">IGP No</th>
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
                <td class="serial-no">${line.serials.length > 0 ? line.serials.map(serial => serial.serial_number).join(', ') : ''}</td>
                <td class="igp-no">${line.igp_numbers.length > 0 ? line.igp_numbers.join(', ') : '—'}</td>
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
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 5px;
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
            <div class="company-logo">CNS</div>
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
              ${data.header.project_name || data.header.project_code || 'N/A'}<br>
              ${data.header.project_code ? `Project Code: ${data.header.project_code}` : ''}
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

