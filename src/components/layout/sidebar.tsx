"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  HandCoins,
  BookOpen,
  Wallet,
  Landmark,
  FileBarChart,
  Shield,
  History,
  X,
  HeartHandshake,
} from "lucide-react";
import { useUIStore } from "@/stores/ui-store";
import type { Role } from "@/lib/rbac";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Role[];
};

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["ADMIN", "ACCOUNTANT", "DATA_ENTRY_OPERATOR"] },
  { href: "/donors", label: "Donors", icon: Users, roles: ["ADMIN", "ACCOUNTANT", "DATA_ENTRY_OPERATOR"] },
  { href: "/donations", label: "Donations", icon: HandCoins, roles: ["ADMIN", "ACCOUNTANT", "DATA_ENTRY_OPERATOR"] },
  { href: "/accounting", label: "Accounting", icon: BookOpen, roles: ["ADMIN", "ACCOUNTANT"] },
  { href: "/expenses", label: "Expenses", icon: Wallet, roles: ["ADMIN", "ACCOUNTANT"] },
  { href: "/reconciliation", label: "Bank Reconciliation", icon: Landmark, roles: ["ADMIN", "ACCOUNTANT"] },
  { href: "/reports", label: "Financial Reports", icon: FileBarChart, roles: ["ADMIN", "ACCOUNTANT"] },
  { href: "/users", label: "User Management", icon: Shield, roles: ["ADMIN"] },
  { href: "/audit-log", label: "Activity Logs", icon: History, roles: ["ADMIN"] },
];

export function Sidebar({
  role,
  variant = "desktop",
}: {
  role: Role;
  variant?: "desktop" | "mobile";
}) {
  const pathname = usePathname();
  const { sidebarCollapsed, mobileNavOpen, setMobileNavOpen } = useUIStore();
  const items = NAV_ITEMS.filter((item) => item.roles.includes(role));

  const content = (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((item) => {
        const active = pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileNavOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-[var(--radius-button)] px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-text-secondary hover:bg-[#efe8dc] hover:text-primary"
            )}
          >
            <Icon size={18} strokeWidth={1.75} className="shrink-0" />
            {(!sidebarCollapsed || variant === "mobile") && (
              <span className="truncate">{item.label}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const brandBlock = (compact: boolean) => (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="h-9 w-9 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center shrink-0 text-accent">
        <HeartHandshake size={18} strokeWidth={2} />
      </div>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="text-sm font-semibold text-primary truncate">
            Maharana Pratap
          </div>
          <div className="text-[11px] font-medium text-text-secondary truncate">
            Gau Upchar Kendra · Sanganer
          </div>
        </div>
      )}
    </div>
  );

  if (variant === "mobile") {
    if (!mobileNavOpen) return null;
    return (
      <div className="fixed inset-0 z-50 flex md:hidden">
        <div className="w-72 bg-surface border-r border-border h-full overflow-y-auto">
          <div className="flex items-center justify-between p-4 border-b border-border">
            {brandBlock(false)}
            <button
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="text-text-secondary hover:text-text"
            >
              <X size={20} />
            </button>
          </div>
          {content}
        </div>
        <div
          className="flex-1 bg-black/30"
          onClick={() => setMobileNavOpen(false)}
        />
      </div>
    );
  }

  return (
    <aside
      className={cn(
        "hidden md:flex md:flex-col border-r border-border bg-surface h-screen sticky top-0 transition-all print:hidden",
        sidebarCollapsed ? "w-[72px]" : "w-64"
      )}
    >
      <div className="h-16 flex items-center px-3.5 border-b border-border">
        {brandBlock(sidebarCollapsed)}
      </div>
      <div className="flex-1 overflow-y-auto">{content}</div>
      {!sidebarCollapsed && (
        <div className="p-3 border-t border-border text-[11px] text-text-muted">
          Sanganer, Bhilwara · Rajasthan
        </div>
      )}
    </aside>
  );
}