import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Theme, DiffMode, Toast } from "../types";

interface UiState {
  theme: Theme;
  diffMode: DiffMode;
  toasts: Toast[];

  // Actions
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  toggleDiffMode: () => void;
  setDiffMode: (mode: DiffMode) => void;
  addToast: (message: string, level?: Toast["level"]) => void;
  removeToast: (id: string) => void;
}

// FS-004: Toggle theme persists preference
// FS-005: Toggle diff mode
export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      theme: "system",
      diffMode: "unified",
      toasts: [],

      toggleTheme: () => {
        const next = get().theme === "light" ? "dark" : "light";
        set({ theme: next });
      },

      setTheme: (theme: Theme) => set({ theme }),

      toggleDiffMode: () => {
        const next = get().diffMode === "unified" ? "sidebyside" : "unified";
        set({ diffMode: next });
      },

      setDiffMode: (diffMode: DiffMode) => set({ diffMode }),

      addToast: (message: string, level: Toast["level"] = "info") => {
        const id = `${Date.now()}-${Math.random()}`;
        const toast: Toast = { id, message, level };
        set((s) => ({ toasts: [...s.toasts, toast] }));
        // Auto-remove after 5 seconds
        setTimeout(() => get().removeToast(id), 5000);
      },

      removeToast: (id: string) => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      },
    }),
    {
      name: "gitpilot-ui",
      partialize: (state) => ({
        theme: state.theme,
        diffMode: state.diffMode,
      }),
    }
  )
);
