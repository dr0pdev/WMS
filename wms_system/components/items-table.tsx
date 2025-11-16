"use client";

import { useState, useMemo, useEffect } from "react";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  ColumnFiltersState,
  SortingState,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowUpDown, ChevronLeft, ChevronRight, Eye, Pencil, Trash2, Copy } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createClient } from "@/lib/supabase/client";
import { EditItemModal } from "@/components/edit-item-modal";
import { DuplicateItemModal } from "@/components/duplicate-item-modal";
import { toast } from "sonner";

type Item = {
  id?: number;
  part_number: string;
  description: string;
  uom: string;
  quantity: number;
  project_code?: string | null;
  item_group_id?: number | null;
  item_location?: string | null;
  item_groups: {
    name: string;
  } | null;
  projects?: {
    project_name: string;
  } | null;
};

type ItemsTableProps = {
  data: Item[];
  loading?: boolean;
  onItemUpdated?: () => void;
};

export function ItemsTable({ data, loading, onItemUpdated }: ItemsTableProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: 10,
  });
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const [serialsOpen, setSerialsOpen] = useState(false);
  const [serialsLoading, setSerialsLoading] = useState(false);
  const [serialsError, setSerialsError] = useState<string | null>(null);
  const [serials, setSerials] = useState<{ serial_number: string | null }[]>([]);
  const [serialsPartNumber, setSerialsPartNumber] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editItem, setEditItem] = useState<Item | null>(null);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [duplicateItem, setDuplicateItem] = useState<Item | null>(null);
  const [deleteLoading, setDeleteLoading] = useState<string | null>(null);

  // Reset pagination to first page when filters change
  useEffect(() => {
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  }, [columnFilters]);

  const handleDeleteItem = async (item: Item) => {
    if (!confirm(`Are you sure you want to delete item "${item.part_number}"? This action cannot be undone.`)) {
      return;
    }

    try {
      setDeleteLoading(item.part_number);
      setOpenRowId(null);
      const supabase = await createClient();

      // Check if item has any serials
      const { data: serials, error: serialsCheckError } = await supabase
        .from("item_serials")
        .select("serial_id")
        .eq("item_id", item.id)
        .limit(1);

      if (serialsCheckError) {
        toast.error("Failed to check item dependencies");
        return;
      }

      if (serials && serials.length > 0) {
        toast.error("Cannot delete item with existing serial numbers. Please remove serials first.");
        return;
      }

      // Check if item is referenced in receipt_lines
      const { data: receiptLines, error: receiptCheckError } = await supabase
        .from("receipt_lines")
        .select("receipt_line_id")
        .eq("item_id", item.id)
        .limit(1);

      if (receiptCheckError) {
        toast.error("Failed to check item dependencies");
        return;
      }

      if (receiptLines && receiptLines.length > 0) {
        toast.error("Cannot delete item with existing receipt records.");
        return;
      }

      // Check if item is referenced in issues_lines
      const { data: issueLines, error: issueCheckError } = await supabase
        .from("issues_lines")
        .select("issue_line_id")
        .eq("item_id", item.id)
        .limit(1);

      if (issueCheckError) {
        toast.error("Failed to check item dependencies");
        return;
      }

      if (issueLines && issueLines.length > 0) {
        toast.error("Cannot delete item with existing issue records.");
        return;
      }

      // Delete the item
      const { error } = await supabase
        .from("items")
        .delete()
        .eq("id", item.id);

      if (error) {
        toast.error(error.message || "Failed to delete item");
        return;
      }

      toast.success(`Item ${item.part_number} deleted successfully`);
      onItemUpdated?.();
    } catch (err: unknown) {
      console.error("Error deleting item:", err);
      toast.error("Failed to delete item");
    } finally {
      setDeleteLoading(null);
    }
  };

  const handleViewSerials = async (partNumber: string, itemId?: number) => {
    setOpenRowId(null);
    setSerialsOpen(true);
    setSerialsPartNumber(partNumber);
    setSerialsLoading(true);
    setSerialsError(null);
    try {
      console.log("Fetching serials for part number:", partNumber);
      const supabase = await createClient();
      
      // First get the item_id if not provided
      let actualItemId = itemId;
      if (!actualItemId) {
        const { data: itemData, error: itemError } = await supabase
          .from("items")
          .select("id")
          .eq("part_number", partNumber)
          .limit(1)
          .maybeSingle();
        if (itemError) throw itemError;
        if (!itemData) throw new Error("Item not found");
        actualItemId = itemData.id;
      }
      
      const { data: rows, error } = await supabase
        .from("item_serials")
        .select("serial_number")
        .eq("item_id", actualItemId)
        .order("serial_number", { ascending: true, nullsFirst: true });
      if (error) {
        setSerialsError(error.message || "Failed to load serials");
        setSerials([]);
      } else {
        setSerials(rows || []);
      }
    } catch (e: unknown) {
      setSerialsError(e instanceof Error ? e.message : "Unexpected error");
      setSerials([]);
    } finally {
      setSerialsLoading(false);
    }
  };

  const handleExportCsv = () => {
    try {
      const rows = table.getFilteredRowModel().rows;
      const header = [
        "part_number",
        "description",
        "uom",
        "item_group_id",
        "item_location",
        "project_code",
        "quantity",
      ];
      const csvRows = [header.join(",")];
      rows.forEach((r) => {
        const item = r.original as Item;
        const itemGroupId = (item.item_group_id ?? "");
        const values = [
          item.part_number,
          item.description,
          item.uom,
          String(itemGroupId),
          item.item_location ?? "",
          item.project_code ?? "",
          String(item.quantity),
        ];
        const escaped = values.map((v) => {
          const s = String(v ?? "");
          if (s.includes("\"") || s.includes(",") || s.includes("\n")) {
            return `"${s.replace(/\"/g, '""')}"`;
          }
          return s;
        });
        csvRows.push(escaped.join(","));
      });
      const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `items_export_${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${rows.length} row(s) to CSV`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to export CSV");
    }
  };

  const columns: ColumnDef<Item>[] = useMemo(
    () => [
      {
        accessorKey: "part_number",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
              className="h-auto p-0 font-medium"
            >
              Part Number
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => (
          <div className="font-medium">{row.getValue("part_number")}</div>
        ),
      },
      {
        accessorKey: "description",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
              className="h-auto p-0 font-medium"
            >
              Description
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => <div>{row.getValue("description")}</div>,
      },
      {
        accessorKey: "uom",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
              className="h-auto p-0 font-medium"
            >
              Unit of Measurement
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => <div>{row.getValue("uom")}</div>,
      },
      {
        accessorKey: "item_group",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
              className="h-auto p-0 font-medium"
            >
              Item Group
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => {
          const itemGroup = row.original.item_groups?.name || "N/A";
          return <div>{itemGroup}</div>;
        },
        filterFn: (row, id, value) => {
          const itemGroup = row.original.item_groups?.name || "";
          return itemGroup.toLowerCase().includes(value.toLowerCase());
        },
      },
      {
        accessorKey: "item_location",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
              className="h-auto p-0 font-medium"
            >
              Location
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => {
          const location = row.getValue("item_location") as string;
          return <div>{location || "N/A"}</div>;
        },
        filterFn: (row, id, value) => {
          const location = (row.getValue("item_location") as string) || "";
          return location.toLowerCase().includes(value.toLowerCase());
        },
      },
      {
        accessorKey: "project_name",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
              className="h-auto p-0 font-medium"
            >
              Project
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => {
          const projectName = row.original.projects?.project_name || "N/A";
          return <div>{projectName}</div>;
        },
        filterFn: (row, id, value) => {
          const projectName = row.original.projects?.project_name || "";
          return projectName.toLowerCase().includes(value.toLowerCase());
        },
      },
      {
        accessorKey: "quantity",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
              className="h-auto p-0 font-medium"
            >
              Quantity
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => {
          const quantity = row.getValue("quantity") as number;
          return <div className="text-right">{quantity}</div>;
        },
      },
    ],
    []
  );

  const table = useReactTable({
    data,
    columns,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    state: {
      sorting,
      columnFilters,
      pagination,
    },
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <p className="text-muted-foreground">Loading items...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex items-center gap-4">
        <Input
          placeholder="Filter by part number..."
          value={(table.getColumn("part_number")?.getFilterValue() as string) ?? ""}
          onChange={(event) =>
            table.getColumn("part_number")?.setFilterValue(event.target.value)
          }
          className="max-w-sm"
        />
        <Input
          placeholder="Filter by description..."
          value={(table.getColumn("description")?.getFilterValue() as string) ?? ""}
          onChange={(event) =>
            table.getColumn("description")?.setFilterValue(event.target.value)
          }
          className="max-w-sm"
        />
        <Input
          placeholder="Filter by item group..."
          value={(table.getColumn("item_group")?.getFilterValue() as string) ?? ""}
          onChange={(event) =>
            table.getColumn("item_group")?.setFilterValue(event.target.value)
          }
          className="max-w-sm"
        />
        <Input
          placeholder="Filter by project..."
          value={(table.getColumn("project_name")?.getFilterValue() as string) ?? ""}
          onChange={(event) =>
            table.getColumn("project_name")?.setFilterValue(event.target.value)
          }
          className="max-w-sm"
        />
      </div>

      {/* Table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <DropdownMenu
                  key={row.id}
                  open={openRowId === row.id}
                  onOpenChange={(isOpen) => {
                    if (!isOpen) setOpenRowId(null);
                  }}
                >
                  <DropdownMenuTrigger asChild>
                    <TableRow
                      data-state={row.getIsSelected() && "selected"}
                      className="cursor-pointer"
                      onClick={() => setOpenRowId(row.id)}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" sideOffset={4}>
                    <DropdownMenuItem onClick={() => handleViewSerials(row.original.part_number, row.original.id)} className="text-blue-600 focus:text-blue-700">
                      <Eye className="mr-2 h-4 w-4" />
                      View Serial Numbers
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { setEditItem(row.original as Item); setEditOpen(true); }} className="text-amber-600 focus:text-amber-700">
                      <Pencil className="mr-2 h-4 w-4" />
                      Edit Details
                    </DropdownMenuItem>
                    <DropdownMenuItem 
                      onClick={() => { 
                        setDuplicateItem(row.original as Item); 
                        setDuplicateOpen(true); 
                      }} 
                      className="text-green-600 focus:text-green-700"
                    >
                      <Copy className="mr-2 h-4 w-4" />
                      Duplicate to Another Project
                    </DropdownMenuItem>
                    <DropdownMenuItem 
                      onClick={() => handleDeleteItem(row.original as Item)} 
                      className="text-red-600 focus:text-red-700"
                      disabled={deleteLoading === row.original.part_number}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      {deleteLoading === row.original.part_number ? "Deleting..." : "Delete Item"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  No items found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Serials Modal */}
      {serialsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSerialsOpen(false)} />
          <div className="relative z-10 w-full max-w-xl">
            <div className="rounded-md border bg-background shadow">
              <div className="flex items-center justify-between border-b p-4">
                <div className="font-semibold">Serial Numbers {serialsPartNumber ? `for ${serialsPartNumber}` : ""}</div>
                <Button variant="outline" size="sm" onClick={() => setSerialsOpen(false)}>Close</Button>
              </div>
              <div className="p-4">
                {serialsError && (
                  <div className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">
                    {serialsError}
                  </div>
                )}
                {serialsLoading ? (
                  <div className="py-6 text-sm text-muted-foreground">Loading serials...</div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Serial Number</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {serials.length ? (
                          serials.map((s, idx) => (
                            <TableRow key={idx}>
                              <TableCell>{s.serial_number ?? "—"}</TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell className="h-24 text-center text-sm text-muted-foreground">
                              No serials found.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pagination */}
      <div className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-muted-foreground">
          {table.getFilteredRowModel().rows.length} of{" "}
          {table.getCoreRowModel().rows.length} row(s) total.
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center space-x-2">
            <p className="text-sm font-medium">Rows per page</p>
            <select
              value={table.getState().pagination.pageSize}
              onChange={(e) => {
                table.setPageSize(Number(e.target.value));
              }}
              className="h-8 w-[70px] rounded border border-input bg-background px-2 text-sm"
            >
              {[10, 20, 30, 40, 50].map((pageSize) => (
                <option key={pageSize} value={pageSize}>
                  {pageSize}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <div className="flex w-[100px] items-center justify-center text-sm font-medium">
              Page {table.getState().pagination.pageIndex + 1} of{" "}
              {table.getPageCount()}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            Export CSV
          </Button>
        </div>
      </div>

      {/* Edit Item Modal */}
      <EditItemModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onItemUpdated={() => {
          setEditOpen(false);
          onItemUpdated?.();
        }}
        item={editItem ? {
          id: editItem.id,
          part_number: editItem.part_number,
          description: editItem.description,
          uom: editItem.uom,
          quantity: editItem.quantity,
          item_group_id: editItem.item_group_id ?? null,
          project_code: editItem.project_code ?? null,
          item_location: editItem.item_location ?? null,
        } : null}
      />

      {/* Duplicate Item Modal */}
      <DuplicateItemModal
        open={duplicateOpen}
        onClose={() => {
          setDuplicateOpen(false);
          setDuplicateItem(null);
        }}
        onItemDuplicated={() => {
          setDuplicateOpen(false);
          setDuplicateItem(null);
          onItemUpdated?.();
        }}
        item={duplicateItem ? {
          part_number: duplicateItem.part_number,
          description: duplicateItem.description,
          uom: duplicateItem.uom,
          quantity: duplicateItem.quantity,
          item_group_id: duplicateItem.item_group_id ?? null,
          item_location: duplicateItem.item_location ?? null,
          project_code: duplicateItem.project_code ?? null,
        } : null}
      />
    </div>
  );
}
