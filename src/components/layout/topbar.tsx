"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import type { Role } from "@/lib/rbac";
import { Button } from "@/components/ui/button";
import { MobileMenuButton } from "../mobile-menu-button";

function getInitials(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export type TopbarUser = {
  id?: string;
  name?: string | null;
  username?: string | null;
  role?: Role | string | null;
};

export function Topbar({ user }: { user?: TopbarUser | null }) {
  const [signingOut, setSigningOut] = useState(false);

  const userName = user?.name?.trim() || "Staff Member";
  const roleLabel = (user?.role ?? "STAFF").replace(/_/g, " ");

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
    } finally {
      window.location.replace("/sign-in");
    }
  };

  return (
    <header className="h-14 border-b border-border bg-surface px-4 md:px-6 flex items-center justify-between gap-4">
      <MobileMenuButton />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-primary truncate">
          {process.env.NEXT_PUBLIC_ORG_NAME ??
            "Maharana Pratap Gau Upchar Kendra, Sanganer"}
        </p>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-full bg-primary/15 border border-primary/25 text-primary font-semibold text-xs flex items-center justify-center shrink-0">
            {getInitials(userName)}
          </div>
          <div className="text-right hidden sm:block leading-tight">
            <div className="text-sm font-medium text-text">{userName}</div>
            <div className="text-xs text-text-muted">
              {user?.username ? `@${user.username} · ` : ""}
              {roleLabel}
            </div>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={signingOut}
          onClick={handleSignOut}
          title="Sign out"
        >
          <LogOut size={14} className="sm:mr-1.5" />
          <span className="hidden sm:inline">
            {signingOut ? "Signing out…" : "Sign out"}
          </span>
        </Button>
      </div>
    </header>
  );
}