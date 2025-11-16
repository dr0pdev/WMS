import { Sidebar } from "@/components/sidebar";
import { LogoutButton } from "@/components/logout-button";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { BackendStatus } from "@/components/backend-status";
import { ItemSearchWrapper } from "@/components/item-search-wrapper";
import { ItemSearchProvider } from "@/components/item-search-provider";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims) {
    redirect("/auth/login");
  }

  const user = data.claims;

  return (
    <ItemSearchProvider>
      <div className="min-h-screen bg-background">
        <Sidebar />
        
        {/* Main Content Area */}
        <main className="transition-all duration-300">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            <div className="flex h-16 items-center justify-between px-6">
              <div className="ml-16 w-32">
                {/* Spacer for sidebar */}
              </div>
              
              {/* Center: Search Bar */}
              <div className="flex-1 flex justify-center px-4">
                <ItemSearchWrapper />
              </div>
              
              <div className="flex items-center gap-4">
                {/* Backend status indicator */}
                <BackendStatus />
                <span className="text-sm text-muted-foreground">
                  {user.email}
                </span>
                <ThemeSwitcher />
                <LogoutButton />
              </div>
            </div>
          </header>

          {/* Page Content */}
          <div className="p-6">
            {children}
          </div>
        </main>
      </div>
    </ItemSearchProvider>
  );
}

