"use client";

import { PrintEditor } from "@/components/print-editor";

export default function PrintEditorPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Print Editor</h1>
        <p className="text-muted-foreground">
          Create and edit documents before printing. Fetch existing records or create from scratch.
        </p>
      </div>
      <PrintEditor />
    </div>
  );
}

