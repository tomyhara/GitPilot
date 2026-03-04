import { create } from "zustand";
import { Model } from "flexlayout-react";
import type { IJsonModel } from "flexlayout-react";
import { defaultLayout } from "../layout/defaultLayout";

interface LayoutState {
  model: Model | null;
  presets: Record<string, IJsonModel>;

  // Actions
  setModel: (model: Model) => void;
  resetToDefault: () => void;
  savePreset: (name: string) => void;
  loadPreset: (name: string) => void;
  deletePreset: (name: string) => void;
}

// FS-006: Save/restore layout model — FlexLayout JSON round-trips correctly
export const useLayoutStore = create<LayoutState>((set, get) => ({
  model: null,
  presets: {},

  setModel: (model: Model) => {
    set({ model });
    // Persist layout to localStorage
    try {
      localStorage.setItem("gitpilot-layout", JSON.stringify(model.toJson()));
    } catch {
      // Ignore storage errors
    }
  },

  resetToDefault: () => {
    const model = Model.fromJson(defaultLayout);
    set({ model });
    localStorage.removeItem("gitpilot-layout");
  },

  savePreset: (name: string) => {
    const { model } = get();
    if (!model) return;
    const json = model.toJson();
    set((s) => ({
      presets: { ...s.presets, [name]: json },
    }));
    try {
      const presets = { ...get().presets };
      localStorage.setItem("gitpilot-presets", JSON.stringify(presets));
    } catch {
      // Ignore storage errors
    }
  },

  loadPreset: (name: string) => {
    const { presets } = get();
    const json = presets[name];
    if (!json) return;
    const model = Model.fromJson(json);
    set({ model });
  },

  deletePreset: (name: string) => {
    set((s) => {
      const presets = { ...s.presets };
      delete presets[name];
      return { presets };
    });
  },
}));

// Initialize from persisted layout
const savedLayout = localStorage.getItem("gitpilot-layout");
if (savedLayout) {
  try {
    const json = JSON.parse(savedLayout) as IJsonModel;
    const model = Model.fromJson(json);
    useLayoutStore.setState({ model });
  } catch {
    // Use default layout on error
  }
}

// Initialize presets
const savedPresets = localStorage.getItem("gitpilot-presets");
if (savedPresets) {
  try {
    const presets = JSON.parse(savedPresets) as Record<string, IJsonModel>;
    useLayoutStore.setState({ presets });
  } catch {
    // Ignore
  }
}
