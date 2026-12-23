import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { SuccessMark } from "./SuccessMark";

const drawn = () => document.querySelector("[data-drawn]");

it("is hidden from screen readers: the heading beside it says what happened", () => {
  render(<SuccessMark />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(document.querySelector("svg")?.closest("[aria-hidden='true']")).not.toBeNull();
});

it("draws its check once, by a style that asks for motion", () => {
  render(<SuccessMark />);
  // The browser drops the class for a visitor who asked for less movement, so the check is simply there.
  const classes = drawn()?.getAttribute("class")?.split(" ") ?? [];
  const animations = classes.filter((name) => name.includes("animate-"));
  expect(animations.length).toBeGreaterThan(0);
  for (const name of animations) expect(name).toMatch(/^motion-safe:/);
  expect(classes.some((name) => name.includes("infinite"))).toBe(false);
});
