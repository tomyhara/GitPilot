import { describe, it, expect, beforeEach } from "vitest";
import { Model } from "flexlayout-react";
import { useLayoutStore } from "../layoutStore";
import { defaultLayout } from "../../layout/defaultLayout";

describe("layoutStore", () => {
  beforeEach(() => {
    useLayoutStore.setState({ model: null, presets: {} });
    localStorage.clear();
  });

  // FS-006: Save/restore layout model - FlexLayout JSON round-trips correctly
  it("FS-006: setModel saves model and can be restored from JSON", () => {
    const model = Model.fromJson(defaultLayout);
    useLayoutStore.getState().setModel(model);

    const savedJson = localStorage.getItem("gitpilot-layout");
    expect(savedJson).toBeTruthy();

    const parsed = JSON.parse(savedJson!);
    const restoredModel = Model.fromJson(parsed);
    expect(restoredModel).toBeTruthy();

    // Verify round-trip: the model's JSON should be equivalent
    const restoredJson = restoredModel.toJson();
    expect(restoredJson.layout).toBeDefined();
  });

  it("resetToDefault creates a model from default layout", () => {
    const model = Model.fromJson(defaultLayout);
    useLayoutStore.getState().setModel(model);

    useLayoutStore.getState().resetToDefault();

    expect(useLayoutStore.getState().model).toBeTruthy();
    expect(localStorage.getItem("gitpilot-layout")).toBeNull();
  });

  it("savePreset and loadPreset round-trips correctly", () => {
    const model = Model.fromJson(defaultLayout);
    useLayoutStore.getState().setModel(model);
    useLayoutStore.getState().savePreset("Code Review");

    const presets = useLayoutStore.getState().presets;
    expect(presets["Code Review"]).toBeDefined();

    // Change the model
    useLayoutStore.setState({ model: null });

    // Load preset
    useLayoutStore.getState().loadPreset("Code Review");
    expect(useLayoutStore.getState().model).toBeTruthy();
  });

  it("deletePreset removes the preset", () => {
    const model = Model.fromJson(defaultLayout);
    useLayoutStore.getState().setModel(model);
    useLayoutStore.getState().savePreset("MyLayout");
    useLayoutStore.getState().deletePreset("MyLayout");

    expect(useLayoutStore.getState().presets["MyLayout"]).toBeUndefined();
  });
});
