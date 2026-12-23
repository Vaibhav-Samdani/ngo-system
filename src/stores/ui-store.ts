"use client";

import { create } from "zustand";

/**
 * The ONLY piece of truly cross-component client state in this app so far:
 * sidebar collapse (desktop) and the mobile nav drawer. Everything else
 * (donor lists, dashboard numbers) comes from the server — per the brief,
 * Zustand is reserved for shared UI state, not a cache for server data.
 */
type UIState = {
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
};

export const useUIStore = create<UIState>((set) => ({
  sidebarCollapsed: false,
  mobileNavOpen: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
}));
