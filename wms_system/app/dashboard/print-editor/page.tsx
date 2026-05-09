"use client";

import { useSearchParams } from "next/navigation";
import { PrintEditor } from "@/components/print-editor";
import { Suspense } from "react";

type DocumentType = "receipt" | "issue" | "temp_issue" | "item" | "vendor" | "daily_in_out" | "item_group_summary" | "person_items_report" | "pending_returns" | "item_pending_report";

const VALID_TYPES: DocumentType[] = [
  "receipt", "issue", "temp_issue", "item", "vendor",
  "daily_in_out", "item_group_summary", "person_items_report",
  "pending_returns", "item_pending_report",
];

function PrintEditorContent() {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type");
  const idParam = searchParams.get("id");

  const initialType = typeParam && VALID_TYPES.includes(typeParam as DocumentType)
    ? (typeParam as DocumentType)
    : undefined;
  const initialId = idParam || undefined;

  return (
    <PrintEditor
      key={`${initialType}-${initialId}`}
      initialType={initialType}
      initialId={initialId}
    />
  );
}

export default function PrintEditorPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Print Editor</h1>
        <p className="text-muted-foreground">
          Create and edit documents before printing. Fetch existing records or create from scratch.
        </p>
      </div>
      <Suspense fallback={<div className="py-8 text-center text-muted-foreground">Loading print editor...</div>}>
        <PrintEditorContent />
      </Suspense>
    </div>
  );
}
