"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function BackendStatus() {
  const [ok, setOk] = useState<boolean | null>(null);
  const [last, setLast] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!cancelled) {
          setOk(res.ok && json?.ok === true);
          setLast(new Date().toLocaleTimeString());
        }
      } catch (e) {
        if (!cancelled) {
          setOk(false);
          setLast(new Date().toLocaleTimeString());
        }
      }
    };
    check();
    const id = setInterval(check, 15000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  return (
    <div className="flex items-center gap-2 text-xs">
      <span
        className={cn(
          "inline-block h-2.5 w-2.5 rounded-full",
          ok === null && "bg-muted",
          ok === true && "bg-green-500",
          ok === false && "bg-red-500",
        )}
        aria-label={ok === true ? "Online" : ok === false ? "Offline" : "Checking"}
      />
      <span className="text-muted-foreground">
        {ok === null ? "Checking..." : ok ? "Online" : "Offline"}
        {last ? ` · ${last}` : ""}
      </span>
    </div>
  );
}

export default BackendStatus;


