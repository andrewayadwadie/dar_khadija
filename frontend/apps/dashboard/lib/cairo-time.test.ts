import { describe, expect, it } from "vitest";
import { fromCairoInput, toCairoInput } from "./cairo-time";

describe("Cairo time", () => {
  it("is two hours ahead of UTC in winter", () => {
    expect(fromCairoInput("2026-12-18T00:00")).toBe("2026-12-17T22:00:00.000Z");
    expect(toCairoInput("2026-12-17T22:00:00Z")).toBe("2026-12-18T00:00");
  });

  it("is three hours ahead in summer", () => {
    expect(fromCairoInput("2026-07-01T12:30")).toBe("2026-07-01T09:30:00.000Z");
    expect(toCairoInput("2026-07-01T09:30:00Z")).toBe("2026-07-01T12:30");
  });

  it("goes there and back for every hour of a year but the one that happens twice", () => {
    const missed: string[] = [];
    for (let hour = 0; hour < 365 * 24; hour += 1) {
      const moment = new Date(Date.UTC(2026, 0, 1) + hour * 3_600_000).toISOString();
      if (fromCairoInput(toCairoInput(moment)) !== moment) missed.push(moment);
    }
    // Clocks go back at midnight on 29 October: 23:00 to 23:59 comes twice and means the second time.
    expect(missed).toEqual(["2026-10-29T20:00:00.000Z"]);
    expect(fromCairoInput("2026-10-29T23:00")).toBe("2026-10-29T21:00:00.000Z");
  });

  it("leaves an empty field empty", () => {
    expect(toCairoInput(null)).toBe("");
    expect(fromCairoInput("")).toBeNull();
  });
});
