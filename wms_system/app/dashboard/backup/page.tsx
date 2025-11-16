"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Database, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function BackupPage() {
  const [isDownloading, setIsDownloading] = useState(false);
  const [lastBackup, setLastBackup] = useState<string | null>(null);

  const handleDownloadBackup = async () => {
    try {
      setIsDownloading(true);
      
      const response = await fetch("/api/backup");
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to generate backup");
      }

      // Get the backup file
      const blob = await response.blob();
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);
      const filename = `wms_backup_${timestamp}.sql`;
      
      // Create download link
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      setLastBackup(new Date().toLocaleString());
      toast.success("Backup downloaded successfully");
    } catch (error) {
      console.error("Backup error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to download backup");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Database Backup</h1>
        <p className="text-muted-foreground">
          Download a complete backup of your database for safekeeping
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            <CardTitle>Create Backup</CardTitle>
          </div>
          <CardDescription>
            Generate and download a SQL backup file containing all your database tables and data
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-lg border p-4 bg-muted/50">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5" />
              <div className="flex-1 space-y-2">
                <h3 className="font-medium">Important Notes</h3>
                <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                  <li>Backups include all tables: projects, items, receipts, issues, vendors, and more</li>
                  <li>The backup file is in SQL format and can be restored using any PostgreSQL client</li>
                  <li>Store backups securely in a safe location</li>
                  <li>Regular backups are recommended for data protection</li>
                  <li>Large databases may take longer to generate</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between p-4 border rounded-lg">
            <div>
              <h3 className="font-medium mb-1">Download Database Backup</h3>
              <p className="text-sm text-muted-foreground">
                {lastBackup 
                  ? `Last backup: ${lastBackup}`
                  : "No backup downloaded yet"}
              </p>
            </div>
            <Button
              onClick={handleDownloadBackup}
              disabled={isDownloading}
              size="lg"
              className="gap-2"
            >
              {isDownloading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Download Backup
                </>
              )}
            </Button>
          </div>

          <div className="rounded-lg border p-4 bg-blue-50 dark:bg-blue-950">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-medium text-blue-900 dark:text-blue-100 mb-1">
                  Backup Contents
                </h3>
                <p className="text-sm text-blue-800 dark:text-blue-200">
                  The backup includes all tables: projects, item_groups, vendors, items, 
                  receipt_headers, receipt_lines, item_serials, issues_headers, issues_lines, 
                  issue_serials, temp_issues_headers, and temp_issues_lines with complete data.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


