/**
 * Chunked CSV parser to prevent UI blocking on large files
 * Parses CSV in chunks and yields control to the UI thread periodically
 */
export async function parseCSVChunked(
  file: File,
  onProgress?: (progress: number) => void
): Promise<string[][]> {
  const CHUNK_SIZE = 64 * 1024; // 64KB chunks
  const text = await file.text();
  const totalLength = text.length;
  const totalChunks = Math.ceil(totalLength / CHUNK_SIZE);
  
  const rows: string[][] = [];
  let cur = "";
  let inQuotes = false;
  let row: string[] = [];
  let processedLength = 0;
  
  // Parse in chunks
  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const chunkStart = chunkIndex * CHUNK_SIZE;
    const chunkEnd = Math.min(chunkStart + CHUNK_SIZE, totalLength);
    const chunk = text.slice(chunkStart, chunkEnd);
    
    // Process chunk
    for (const ch of chunk) {
      if (ch === '"') {
        if (inQuotes && cur.endsWith('"')) {
          cur = cur.slice(0, -1) + '"';
        }
        inQuotes = !inQuotes;
        cur += '"';
      } else if (ch === ',' && !inQuotes) {
        row.push(cur);
        cur = "";
      } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
        if (cur !== "" || row.length > 0) {
          row.push(cur);
          rows.push(row);
          row = [];
        }
        cur = "";
      } else {
        cur += ch;
      }
    }
    
    processedLength = chunkEnd;
    
    // Update progress
    if (onProgress) {
      const progress = (processedLength / totalLength) * 100;
      onProgress(Math.min(progress, 100));
    }
    
    // Yield to UI thread every chunk
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  
  // Handle remaining data
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  
  // Normalize: trim quotes and spaces
  const normalized = rows
    .map((r) => r.map((c) => {
      let s = c.trim();
      if (s.startsWith('"') && s.endsWith('"')) {
        s = s.slice(1, -1).replace(/""/g, '"');
      }
      return s;
    }))
    .filter((r) => r.some((c) => c !== ""));
  
  return normalized;
}

