"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Menu,
  X,
  LayoutDashboard,
  Package,
  Truck,
  FileText,
  FolderKanban,
  Users,
} from "lucide-react";

interface SidebarProps {
  className?: string;
}

const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Items", href: "/dashboard/items", icon: Package },
  { name: "Receipts", href: "/dashboard/receipts", icon: Truck },
  { name: "Issues", href: "/dashboard/issues", icon: FileText },
  { name: "Projects", href: "/dashboard/projects", icon: FolderKanban },
  { name: "Vendors", href: "/dashboard/vendors", icon: Users },
];

export function Sidebar({ className }: SidebarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [backendOk, setBackendOk] = useState<boolean | null>(null);
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    let isCancelled = false;

    const checkHealth = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!isCancelled) {
          setBackendOk(res.ok && json?.ok === true);
          setLastChecked(new Date().toLocaleTimeString());
        }
      } catch (e) {
        if (!isCancelled) {
          setBackendOk(false);
          setLastChecked(new Date().toLocaleTimeString());
        }
      }
    };

    // Initial check and interval
    checkHealth();
    const id = setInterval(checkHealth, 15000); // every 15s
    return () => {
      isCancelled = true;
      clearInterval(id);
    };
  }, []);

  // Auto-collapse sidebar when route changes
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  return (
    <>
      {/* Toggle Button */}
      <Button
        variant="outline"
        size="icon"
        className="fixed top-4 left-4 z-50"
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
      </Button>

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed left-0 top-0 h-screen bg-card border-r transition-all duration-300 z-40",
          isOpen ? "w-64" : "w-0 overflow-hidden",
          className
        )}
      >
        <div className="flex flex-col h-full pt-20 px-4">
          {/* Logo/Title */}
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-foreground">WMS</h1>
            {/* <p className="text-sm text-muted-foreground">
              Warehouse Management System
            </p> */}
          </div>

          {/* Navigation */}
          <nav className="flex-1 space-y-2">
            {navigation.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {item.name}
                </Link>
              );
            })}
          </nav>

          {/* Footer */}
          <div className="py-4 border-t space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Backend</span>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "inline-block h-2.5 w-2.5 rounded-full",
                    backendOk === null && "bg-muted",
                    backendOk === true && "bg-green-500",
                    backendOk === false && "bg-red-500",
                  )}
                  aria-label={backendOk === true ? "Online" : backendOk === false ? "Offline" : "Checking"}
                />
                <span className="text-muted-foreground">
                  {backendOk === null ? "Checking..." : backendOk ? "Online" : "Offline"}
                  {lastChecked ? ` · ${lastChecked}` : ""}
                </span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground text-center">
              © WMS
            </p>
          </div>
        </div>
      </aside>

      {/* Spacer for main content */}
      <div className={cn("transition-all duration-300", isOpen ? "ml-64" : "ml-0")} />
    </>
  );
}

