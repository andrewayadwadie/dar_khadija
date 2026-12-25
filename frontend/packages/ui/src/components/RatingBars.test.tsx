import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RatingBars } from "./RatingBars";

const say = {
  ar: (stars: number, count: number) => `${stars} نجوم: ${count} تقييم`,
  en: (stars: number, count: number) => `${stars} stars: ${count} ratings`,
};

const rows = () => screen.getAllByRole("listitem");
const bars = () =>
  [...document.querySelectorAll<HTMLElement>("[data-bar]")].map((bar) => bar.style.inlineSize);

describe("RatingBars", () => {
  it("says each row in words, the five stars first", () => {
    render(<RatingBars stars={[1, 0, 2, 5, 12]} rowName={say.en} locale="en" />);
    expect(rows().map((row) => row.querySelector(".sr-only")?.textContent)).toEqual([
      "5 stars: 12 ratings",
      "4 stars: 5 ratings",
      "3 stars: 2 ratings",
      "2 stars: 0 ratings",
      "1 stars: 1 ratings",
    ]);
  });

  it("hides what the sentence already says, and shows it in the page's digits", () => {
    render(<RatingBars stars={[0, 0, 0, 0, 12]} rowName={say.ar} locale="ar" />);
    const [first] = rows();
    const shown = [...(first?.querySelectorAll("[aria-hidden=true]") ?? [])]
      .map((part) => part.textContent)
      .join(" ");
    expect(shown).toContain("٥");
    expect(shown).toContain("١٢");
  });

  it("draws each bar as its share of all ratings", () => {
    render(<RatingBars stars={[1, 0, 1, 0, 2]} rowName={say.en} locale="en" />);
    expect(bars()).toEqual(["50%", "0%", "25%", "0%", "25%"]);
  });

  it("grows from the reading start: the bar has no side of its own", () => {
    render(<RatingBars stars={[1, 1, 1, 1, 1]} rowName={say.en} locale="en" />);
    for (const bar of document.querySelectorAll<HTMLElement>("[data-bar]")) {
      expect(bar.style.left + bar.style.right).toBe("");
      expect(bar.className).not.toMatch(/\b(left|right|ml|mr)-/);
    }
  });

  it("stands empty without ratings", () => {
    render(<RatingBars stars={[0, 0, 0, 0, 0]} rowName={say.en} locale="en" />);
    expect(rows()).toHaveLength(5);
    expect(bars()).toEqual(["0%", "0%", "0%", "0%", "0%"]);
  });
});
