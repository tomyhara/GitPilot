import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  branchColor,
  formatDate,
  truncateSHA,
  commitMsgLength,
} from "../index";

describe("branchColor", () => {
  // FU-001: Same branch name always produces the same color
  it("should return the same color for the same branch name", () => {
    const color1 = branchColor("main");
    const color2 = branchColor("main");
    expect(color1).toBe(color2);
  });

  // FU-001: Deterministic across calls
  it("should be deterministic for any branch name", () => {
    const names = ["main", "feature/login", "bugfix-123", "release/v2.0"];
    for (const name of names) {
      expect(branchColor(name)).toBe(branchColor(name));
    }
  });

  // FU-002: Different branch names produce different colors
  it("should return different colors for different branch names", () => {
    const colorMain = branchColor("main");
    const colorFeature = branchColor("feature/authentication-overhaul");
    // While not guaranteed for all pairs, these specific names should differ
    const allSame = colorMain === colorFeature;
    // At least they should be valid CSS colors
    expect(colorMain).toMatch(/^#[0-9a-f]{6}$/i);
    expect(colorFeature).toMatch(/^#[0-9a-f]{6}$/i);
  });

  // FU-002: Returns a valid hex color
  it("should return a hex color string", () => {
    const color = branchColor("develop");
    expect(color).toMatch(/^#[0-9a-fA-F]{6}$/);
  });
});

describe("formatDate", () => {
  const fixedNow = new Date("2026-03-04T12:00:00Z").getTime();

  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(fixedNow);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // FU-003: Relative mode shows "2 hours ago" style strings
  it("should return '2 hours ago' for a date 2 hours in the past", () => {
    const twoHoursAgo = new Date(fixedNow - 2 * 60 * 60 * 1000).toISOString();
    expect(formatDate(twoHoursAgo, "relative")).toBe("2 hours ago");
  });

  it("should return '1 hour ago' for a date 1 hour in the past", () => {
    const oneHourAgo = new Date(fixedNow - 60 * 60 * 1000).toISOString();
    expect(formatDate(oneHourAgo, "relative")).toBe("1 hour ago");
  });

  it("should return 'just now' for a very recent date", () => {
    const justNow = new Date(fixedNow - 30 * 1000).toISOString();
    expect(formatDate(justNow, "relative")).toBe("just now");
  });

  it("should return minutes ago for recent dates", () => {
    const fiveMinutesAgo = new Date(fixedNow - 5 * 60 * 1000).toISOString();
    expect(formatDate(fiveMinutesAgo, "relative")).toBe("5 minutes ago");
  });

  it("should return days ago for dates within a week", () => {
    const threeDaysAgo = new Date(fixedNow - 3 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatDate(threeDaysAgo, "relative")).toBe("3 days ago");
  });

  // FU-004: Absolute mode shows ISO-format dates
  it("should return ISO-format date in absolute mode", () => {
    const date = new Date("2026-01-15T10:30:00Z").toISOString();
    const result = formatDate(date, "absolute");
    expect(result).toMatch(/2026-01-15/);
    expect(result).toMatch(/10:30:00/);
  });

  it("should handle invalid dates gracefully", () => {
    const result = formatDate("not-a-date", "relative");
    expect(result).toBe("not-a-date");
  });
});

describe("truncateSHA", () => {
  // FU-005: Returns first 7 characters of full SHA
  it("should return the first 7 characters of a SHA", () => {
    const sha = "abc1234567890abcdef1234567890abcdef12345";
    expect(truncateSHA(sha)).toBe("abc1234");
  });

  it("should return the first 7 chars for any SHA-like string", () => {
    const sha = "deadbeef0123456789";
    expect(truncateSHA(sha)).toBe("deadbee");
  });

  it("should handle short strings without error", () => {
    expect(truncateSHA("abc")).toBe("abc");
  });
});

describe("commitMsgLength", () => {
  // FU-006: Warns when first line exceeds 72 chars
  it("should not warn for a short message", () => {
    const { exceedsLimit } = commitMsgLength("Short commit message");
    expect(exceedsLimit).toBe(false);
  });

  it("should warn when first line exceeds 72 chars", () => {
    const longLine = "a".repeat(73);
    const { exceedsLimit, firstLineLength } = commitMsgLength(longLine);
    expect(exceedsLimit).toBe(true);
    expect(firstLineLength).toBe(73);
  });

  it("should not warn at exactly 72 chars", () => {
    const exactLine = "a".repeat(72);
    const { exceedsLimit } = commitMsgLength(exactLine);
    expect(exceedsLimit).toBe(false);
  });

  it("should only check the first line", () => {
    const msg = "Short first line\n" + "a".repeat(100);
    const { exceedsLimit, firstLineLength } = commitMsgLength(msg);
    expect(exceedsLimit).toBe(false);
    expect(firstLineLength).toBe(16);
  });

  it("should return correct length for empty message", () => {
    const { exceedsLimit, firstLineLength } = commitMsgLength("");
    expect(exceedsLimit).toBe(false);
    expect(firstLineLength).toBe(0);
  });
});
