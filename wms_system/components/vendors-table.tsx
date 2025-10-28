"use client";

import { useState, useMemo } from "react";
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
import { ArrowUpDown, ChevronLeft, ChevronRight, Trash2, Edit } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

type Vendor = {
  vendor_id: number;
  vendor_name: string;
};

type VendorsTableProps = {
  data: Vendor[];
  loading?: boolean;
  onVendorUpdated?: () => void;
};

export function VendorsTable({ data, loading, onVendorUpdated }: VendorsTableProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: 10,
  });
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState<number | null>(null);

  const handleDeleteVendor = async (vendorId: number, vendorName: string) => {
    if (!confirm(`Are you sure you want to delete vendor "${vendorName}"? This action cannot be undone.`)) {
      return;
    }

    try {
      setDeleteLoading(vendorId);
      const supabase = await createClient();
      
      // Check if vendor has any receipts
      const { data: receipts, error: receiptsError } = await supabase
        .from("receipt_headers")
        .select("receipt_id")
        .eq("vendor_id", vendorId)
        .limit(1);

      if (receiptsError) {
        toast.error("Failed to check vendor dependencies");
        return;
      }

      if (receipts && receipts.length > 0) {
        toast.error("Cannot delete vendor with existing receipts. Please remove receipts first.");
        return;
      }

      // Delete the vendor
      const { error } = await supabase
        .from("vendors")
        .delete()
        .eq("vendor_id", vendorId);

      if (error) {
        toast.error(error.message || "Failed to delete vendor");
        return;
      }

      toast.success("Vendor deleted successfully");
      onVendorUpdated?.();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed to delete vendor");
    } finally {
      setDeleteLoading(null);
    }
  };

  const handleExportCsv = () => {
    try {
      const rows = table.getFilteredRowModel().rows;
      const header = ["vendor_id", "vendor_name"];
      const csvRows = [header.join(",")];
      rows.forEach((r) => {
        const vendor = r.original as Vendor;
        const values = [
          vendor.vendor_id,
          vendor.vendor_name,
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
      a.download = `vendors_export_${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${rows.length} vendor(s) to CSV`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to export CSV");
    }
  };

  const columns: ColumnDef<Vendor>[] = useMemo(
    () => [
      {
        accessorKey: "vendor_id",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
              className="h-auto p-0 font-medium"
            >
              Vendor ID
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => (
          <div className="font-medium">{row.getValue("vendor_id")}</div>
        ),
      },
      {
        accessorKey: "vendor_name",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
              className="h-auto p-0 font-medium"
            >
              Vendor Name
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => <div>{row.getValue("vendor_name")}</div>,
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
        <p className="text-muted-foreground">Loading vendors...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex items-center gap-4">
        <Input
          placeholder="Filter by vendor ID..."
          value={(table.getColumn("vendor_id")?.getFilterValue() as string) ?? ""}
          onChange={(event) =>
            table.getColumn("vendor_id")?.setFilterValue(event.target.value)
          }
          className="max-w-sm"
        />
        <Input
          placeholder="Filter by vendor name..."
          value={(table.getColumn("vendor_name")?.getFilterValue() as string) ?? ""}
          onChange={(event) =>
            table.getColumn("vendor_name")?.setFilterValue(event.target.value)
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
                <TableHead className="w-[100px]">Actions</TableHead>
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
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                              <span className="sr-only">Open menu</span>
                              <Edit className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem 
                              onClick={() => handleDeleteVendor(row.original.vendor_id, row.original.vendor_name)} 
                              className="text-red-600 focus:text-red-700"
                              disabled={deleteLoading === row.original.vendor_id}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              {deleteLoading === row.original.vendor_id ? "Deleting..." : "Delete Vendor"}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  </DropdownMenuTrigger>
                </DropdownMenu>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length + 1}
                  className="h-24 text-center"
                >
                  No vendors found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      <div className="relative flex items-center justify-between space-x-2 py-4">
        <div className="flex-1 text-sm text-muted-foreground">
          {table.getFilteredRowModel().rows.length} of{" "}
          {table.getCoreRowModel().rows.length} vendor(s) total.
        </div>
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
        <div className="absolute right-0">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            Export CSV
          </Button>
        </div>
      </div>
    </div>
  );
}
