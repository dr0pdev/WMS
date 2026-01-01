"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Database, Loader2 } from "lucide-react";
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

      const blob = await response.blob();
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);
      const filename = `stockflow_backup_${timestamp}.sql`;
      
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
          Download a complete backup of your database
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            <CardTitle>Create Backup</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                {lastBackup 
                  ? `Last backup: ${lastBackup}`
                  : "No backup downloaded yet"}
              </p>
            </div>
            <Button
              onClick={handleDownloadBackup}
              disabled={isDownloading}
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
        </CardContent>
      </Card>
    </div>
  );
}


