"use client";

import { Menu } from "lucide-react";
import { useUIStore } from "@/stores/ui-store";

export function MobileMenuButton() {
  const mobileNavOpen = useUIStore((state) => state.mobileNavOpen);
  const setMobileNavOpen = useUIStore((state) => state.setMobileNavOpen);

  return (
    <button
      type="button"
      onClick={() => setMobileNavOpen(true)}
      aria-label="Open navigation menu"
      aria-expanded={mobileNavOpen}
      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary transition-colors hover:bg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 md:hidden"
    >
      <Menu size={20} aria-hidden="true" />
    </button>
  );
}