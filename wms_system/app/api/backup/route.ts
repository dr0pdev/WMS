import { NextResponse } from "next/server";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase/server";

// This route requires service role key for full database access
export async function GET() {
  try {
    // Verify user is authenticated
    const supabaseServer = await createServerClient();
    const { data: { user }, error: authError } = await supabaseServer.auth.getUser();
    
    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized. Please log in to access backups." },
        { status: 401 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json(
        { error: "Backup service not configured. Missing Supabase credentials." },
        { status: 500 }
      );
    }

    // Create admin client with service role key
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Get database connection string from environment
    const dbUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
    
    if (!dbUrl) {
      // Fallback: Generate SQL dump using Supabase REST API
      return await generateBackupViaAPI(supabaseAdmin);
    }

    // If we have direct DB access, we could use pg_dump here
    // For now, use API-based backup
    return await generateBackupViaAPI(supabaseAdmin);
  } catch (error) {
    console.error("Backup error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate backup" },
      { status: 500 }
    );
  }
}

async function generateBackupViaAPI(supabase: SupabaseClient) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);
  const backupName = `stockflow_backup_${timestamp}.sql`;
  
  let sqlDump = `-- StockFlow Database Backup
-- Generated: ${new Date().toISOString()}
-- Database: ${process.env.NEXT_PUBLIC_SUPABASE_URL}

BEGIN;

`;

  // List of tables to backup (in order to respect foreign keys)
  const tables = [
    "projects",
    "item_groups",
    "vendors",
    "items",
    "receipt_headers",
    "receipt_lines",
    "item_serials",
    "issues_headers",
    "issues_lines",
    "issue_serials",
    "temp_issues_headers",
    "temp_issues_lines",
    "temp_issue_serials",
  ];

  try {
    // Backup each table
    for (const table of tables) {
      sqlDump += `\n-- Table: ${table}\n`;
      
      // Paginate through all rows (Supabase limits responses to 1000 rows per request)
      const PAGE_SIZE = 1000;
      let offset = 0;
      let totalRows = 0;
      let hasMore = true;
      let tableError = false;

      while (hasMore) {
        const { data, error } = await supabase
          .from(table)
          .select("*")
          .range(offset, offset + PAGE_SIZE - 1);

        if (error) {
          sqlDump += `-- Error reading table ${table}: ${error.message}\n`;
          tableError = true;
          break;
        }

        if (!data || data.length === 0) {
          break;
        }

        for (const row of data) {
          const columns = Object.keys(row);
          const values = columns.map((col) => {
            const value = row[col];
            if (value === null) return "NULL";
            if (typeof value === "string") {
              return `'${value.replace(/'/g, "''")}'`;
            }
            if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
            if (value instanceof Date) return `'${value.toISOString()}'`;
            return String(value);
          });

          sqlDump += `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${values.join(", ")});\n`;
        }

        totalRows += data.length;
        offset += PAGE_SIZE;
        hasMore = data.length === PAGE_SIZE;
      }

      if (!tableError && totalRows === 0) {
        sqlDump += `-- Table ${table} is empty\n`;
      } else if (!tableError) {
        sqlDump += `-- ${totalRows} rows exported\n`;
      }
    }

    sqlDump += "\nCOMMIT;\n";

    // Return as downloadable file
    return new NextResponse(sqlDump, {
      headers: {
        "Content-Type": "application/sql",
        "Content-Disposition": `attachment; filename="${backupName}"`,
      },
    });
  } catch (error) {
    throw new Error(`Failed to generate backup: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}

