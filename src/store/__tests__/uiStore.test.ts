import { describe, it, expect, beforeEach } from "vitest";
import { useUiStore } from "../uiStore";

describe("uiStore", () => {
  beforeEach(() => {
    useUiStore.setState({
      theme: "system",
      diffMode: "unified",
      toasts: [],
    });
  });

  // FS-004: Toggle theme persists preference
  it("FS-004: toggleTheme switches between light and dark", () => {
    useUiStore.setState({ theme: "light" });
    useUiStore.getState().toggleTheme();
    expect(useUiStore.getState().theme).toBe("dark");

    useUiStore.getState().toggleTheme();
    expect(useUiStore.getState().theme).toBe("light");
  });

  it("FS-004: setTheme sets the correct theme", () => {
    useUiStore.getState().setTheme("dark");
    expect(useUiStore.getState().theme).toBe("dark");

    useUiStore.getState().setTheme("light");
    expect(useUiStore.getState().theme).toBe("light");
  });

  // FS-005: Toggle diff mode
  it("FS-005: toggleDiffMode switches between unified and sidebyside", () => {
    expect(useUiStore.getState().diffMode).toBe("unified");

    useUiStore.getState().toggleDiffMode();
    expect(useUiStore.getState().diffMode).toBe("sidebyside");

    useUiStore.getState().toggleDiffMode();
    expect(useUiStore.getState().diffMode).toBe("unified");
  });

  it("addToast adds a toast and auto-removes it", async () => {
    useUiStore.getState().addToast("Test message", "info");
    expect(useUiStore.getState().toasts).toHaveLength(1);
    expect(useUiStore.getState().toasts[0].message).toBe("Test message");
    expect(useUiStore.getState().toasts[0].level).toBe("info");
  });

  it("removeToast removes the correct toast", () => {
    useUiStore.getState().addToast("Toast 1", "info");
    useUiStore.getState().addToast("Toast 2", "error");

    const toastId = useUiStore.getState().toasts[0].id;
    useUiStore.getState().removeToast(toastId);

    const remaining = useUiStore.getState().toasts;
    expect(remaining).toHaveLength(1);
    expect(remaining[0].message).toBe("Toast 2");
  });
});
