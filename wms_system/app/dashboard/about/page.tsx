"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  Code, 
  Database, 
  Palette, 
  Package, 
  Zap, 
  Shield,
  Globe,
  Layers
} from "lucide-react";

const technologies = [
  {
    category: "Frontend Framework",
    icon: Code,
    items: [
      { name: "Next.js", description: "React framework with App Router for server-side rendering and routing" },
      { name: "React 19", description: "Latest React library for building user interfaces" },
      { name: "TypeScript", description: "Typed superset of JavaScript for better code quality and developer experience" },
    ],
  },
  {
    category: "Backend & Database",
    icon: Database,
    items: [
      { name: "Supabase", description: "Open-source Firebase alternative providing PostgreSQL database, authentication, and real-time capabilities" },
      { name: "PostgreSQL", description: "Advanced open-source relational database (via Supabase)" },
    ],
  },
  {
    category: "UI Components & Styling",
    icon: Palette,
    items: [
      { name: "Tailwind CSS", description: "Utility-first CSS framework for rapid UI development" },
      { name: "shadcn/ui", description: "Re-usable components built with Radix UI and Tailwind CSS" },
      { name: "Radix UI", description: "Unstyled, accessible component primitives for React" },
      { name: "Lucide React", description: "Beautiful & consistent icon library" },
    ],
  },
  {
    category: "Data Visualization",
    icon: Layers,
    items: [
      { name: "Recharts", description: "Composable charting library built on React components" },
    ],
  },
  {
    category: "Forms & Validation",
    icon: Package,
    items: [
      { name: "Formik", description: "Form library for React that helps with form state management and validation" },
    ],
  },
  {
    category: "Utilities & Features",
    icon: Zap,
    items: [
      { name: "next-themes", description: "Theme switching library for Next.js (dark/light mode)" },
      { name: "Sonner", description: "Toast notification library for React" },
      { name: "class-variance-authority", description: "Utility for building component variants" },
      { name: "clsx & tailwind-merge", description: "Utilities for conditional classNames and merging Tailwind classes" },
    ],
  },
  {
    category: "Data Management",
    icon: Shield,
    items: [
      { name: "@tanstack/react-table", description: "Headless UI for building powerful tables & datagrids" },
    ],
  },
  {
    category: "Deployment & Infrastructure",
    icon: Globe,
    items: [
      { name: "Vercel", description: "Platform for deploying Next.js applications (implied by Next.js)" },
    ],
  },
];

export default function AboutPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">About</h1>
        <p className="text-muted-foreground">
          Technologies and tools used to build this Warehouse Management System
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Project Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground mb-4">
            This Warehouse Management System (WMS) is a comprehensive solution for managing inventory, 
            tracking receipts, issues, projects, and vendors. Built with modern web technologies to provide 
            a fast, responsive, and user-friendly experience.
          </p>
          <div className="grid gap-4 md:grid-cols-2 mt-6">
            <div className="p-4 border rounded-lg">
              <h3 className="font-semibold mb-2">Key Features</h3>
              <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                <li>Real-time inventory tracking</li>
                <li>Receipt and issue management</li>
                <li>Project-based item allocation</li>
                <li>Temporary issue tracking</li>
                <li>Vendor management</li>
                <li>Data visualization and analytics</li>
                <li>Dark mode support</li>
                <li>Responsive design</li>
              </ul>
            </div>
            <div className="p-4 border rounded-lg">
              <h3 className="font-semibold mb-2">Architecture</h3>
              <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                <li>Server-side rendering with Next.js</li>
                <li>Type-safe API with TypeScript</li>
                <li>Real-time database with Supabase</li>
                <li>Row-level security policies</li>
                <li>Component-based UI architecture</li>
                <li>Optimized for performance</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-6">
        {technologies.map((category) => {
          const Icon = category.icon;
          return (
            <Card key={category.category}>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Icon className="h-5 w-5" />
                  <CardTitle>{category.category}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  {category.items.map((item) => (
                    <div key={item.name} className="p-3 border rounded-lg hover:bg-accent/50 transition-colors">
                      <h4 className="font-semibold text-sm mb-1">{item.name}</h4>
                      <p className="text-xs text-muted-foreground">{item.description}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Version Information</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>
              <span className="font-semibold">Framework:</span> Next.js (Latest) with App Router
            </p>
            <p>
              <span className="font-semibold">Runtime:</span> React 19
            </p>
            <p>
              <span className="font-semibold">Language:</span> TypeScript 5
            </p>
            <p>
              <span className="font-semibold">Database:</span> PostgreSQL via Supabase
            </p>
            <p>
              <span className="font-semibold">Styling:</span> Tailwind CSS 3.4
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

