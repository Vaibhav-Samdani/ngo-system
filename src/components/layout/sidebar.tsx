
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  HandCoins,
  BookOpen,
  Wallet,
  FileBarChart,
  Shield,
  History,
  X,
  HeartHandshake,
  ChevronRight,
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
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["ADMIN", "ACCOUNTANT", "DATA_ENTRY_OPERATOR"],
  },
  {
    href: "/donors",
    label: "Donors",
    icon: Users,
    roles: ["ADMIN", "ACCOUNTANT", "DATA_ENTRY_OPERATOR"],
  },
  {
    href: "/donations",
    label: "Donations",
    icon: HandCoins,
    roles: ["ADMIN", "ACCOUNTANT", "DATA_ENTRY_OPERATOR"],
  },
  {
    href: "/accounts",
    label: "Accounting",
    icon: BookOpen,
    roles: ["ADMIN", "ACCOUNTANT"],
  },
  {
    href: "/expenses",
    label: "Expenses",
    icon: Wallet,
    roles: ["ADMIN", "ACCOUNTANT"],
  },
  {
    href: "/reports",
    label: "Financial Reports",
    icon: FileBarChart,
    roles: ["ADMIN", "ACCOUNTANT"],
  },
  {
    href: "/users",
    label: "User Management",
    icon: Shield,
    roles: ["ADMIN"],
  },
  {
    href: "/audit-log",
    label: "Activity Logs",
    icon: History,
    roles: ["ADMIN"],
  },
];

export function Sidebar({
  role,
  variant = "desktop",
}: {
  role: Role;
  variant?: "desktop" | "mobile";
}) {
  const pathname = usePathname();

  const {
    sidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
  } = useUIStore();

  const items = NAV_ITEMS.filter((item) =>
    item.roles.includes(role)
  );

  const closeMobileNav = () => {
    setMobileNavOpen(false);
  };

  const isActive = (href: string) => {
    if (href === "/dashboard") {
      return pathname === href;
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  // -----------------------------------------------
  // BRAND
  // -----------------------------------------------

  const brandBlock = (compact: boolean) => (
    <Link
      href="/dashboard"
      onClick={closeMobileNav}
      className="flex min-w-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
        <HeartHandshake size={21} strokeWidth={2} />
      </div>

      {!compact && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-bold text-primary">
            Maharana Pratap
          </p>

          <p className="mt-1 truncate text-[11px] font-medium text-text-secondary">
            Gau Upchar Kendra · Sanganer
          </p>
        </div>
      )}
    </Link>
  );

  // -----------------------------------------------
  // NAVIGATION
  // -----------------------------------------------

  const navigation = (
    <nav
      aria-label="Main navigation"
      className="flex flex-col gap-1.5 p-3"
    >
      {items.map((item) => {
        const active = isActive(item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={closeMobileNav}
            aria-current={active ? "page" : undefined}
            title={sidebarCollapsed && variant === "desktop" ? item.label : undefined}
            className={cn(
              "group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
              "transition-colors duration-200",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-text-secondary hover:bg-[#efe8dc] hover:text-primary"
            )}
          >
            <Icon
              size={19}
              strokeWidth={1.8}
              className="shrink-0"
            />

            {(!sidebarCollapsed || variant === "mobile") && (
              <>
                <span className="min-w-0 flex-1 truncate">
                  {item.label}
                </span>

                {active && (
                  <ChevronRight
                    size={16}
                    className="shrink-0 opacity-80"
                  />
                )}
              </>
            )}
          </Link>
        );
      })}
    </nav>
  );

  // -----------------------------------------------
  // MOBILE DRAWER
  // -----------------------------------------------

  if (variant === "mobile") {
    if (!mobileNavOpen) return null;

    return (
      <div className="fixed inset-0 z-50 md:hidden">

        {/* Overlay */}

        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={closeMobileNav}
          className="absolute inset-0 h-full w-full bg-black/40 backdrop-blur-[2px]"
        />

        {/* Drawer */}

        <aside
          id="mobile-sidebar"
          aria-label="Mobile navigation"
          className="absolute inset-y-0 left-0 flex h-full w-[min(85vw,320px)] flex-col border-r border-border bg-surface shadow-2xl animate-in slide-in-from-left duration-200"
        >
          {/* Header */}

          <div className="flex min-h-16 items-center justify-between border-b border-border px-4 py-3">
            {brandBlock(false)}

            <button
              type="button"
              onClick={closeMobileNav}
              aria-label="Close navigation"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-[#efe8dc] hover:text-primary"
            >
              <X size={21} />
            </button>
          </div>

          {/* Navigation */}

          <div className="flex-1 overflow-y-auto overscroll-contain">
            {navigation}
          </div>

          {/* Footer */}

          <div className="border-t border-border px-4 py-4">
            <p className="text-xs font-medium text-text-secondary">
              Sanganer, Bhilwara
            </p>

            <p className="mt-1 text-[11px] text-text-muted">
              Rajasthan, India
            </p>
          </div>
        </aside>
      </div>
    );
  }

  // -----------------------------------------------
  // DESKTOP / TABLET SIDEBAR
  // -----------------------------------------------

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 md:flex print:hidden",
        sidebarCollapsed ? "w-[72px]" : "w-64"
      )}
    >
      {/* Brand Header */}

      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-border",
          sidebarCollapsed ? "justify-center px-2" : "px-3.5"
        )}
      >
        {brandBlock(sidebarCollapsed)}
      </div>

      {/* Navigation */}

      <div className="flex-1 overflow-y-auto overscroll-contain">
        {navigation}
      </div>

      {/* Footer */}

      {!sidebarCollapsed && (
        <div className="shrink-0 border-t border-border px-4 py-3">
          <p className="text-[11px] font-medium text-text-muted">
            Sanganer, Bhilwara · Rajasthan
          </p>
        </div>
      )}
    </aside>
  );
}
