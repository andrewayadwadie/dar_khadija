import { act, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { theme, useTheme } from "./theme";
import { ThemeScript } from "./ThemeScript";

let deviceIsDark = false;
const html = document.documentElement;

beforeEach(() => {
  deviceIsDark = false;
  localStorage.clear();
  html.removeAttribute("data-theme");
  vi.stubGlobal("matchMedia", () => ({
    matches: deviceIsDark,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

it("carries the word that lets it run in the dashboard", () => {
  const { container } = render(<ThemeScript nonce="once" />);
  expect(container.querySelector("script")?.nonce).toBe("once");
});

function Current() {
  return <output>{useTheme()[0]}</output>;
}

it("follows the device when the browser builds the page itself", () => {
  deviceIsDark = true;
  render(<ThemeScript />);
  expect(html.getAttribute("data-theme")).toBe("dark");
});

it("prefers the saved choice, and ignores an invalid one", () => {
  deviceIsDark = true;
  localStorage.setItem("dk-theme", "light");
  theme.refresh();
  expect(theme.get()).toBe("light");

  localStorage.setItem("dk-theme", "pink");
  theme.refresh();
  expect(theme.get()).toBe("dark");
});

it("saves a choice, tells the components, and can go back to the device", () => {
  render(<Current />);
  act(() => void theme.set("dark"));
  expect(screen.getByRole("status").textContent).toBe("dark");
  expect(localStorage.getItem("dk-theme")).toBe("dark");

  act(() => void theme.set("system"));
  expect(screen.getByRole("status").textContent).toBe("light");
  expect(localStorage.getItem("dk-theme")).toBeNull();
});

it("follows a choice made in another tab", () => {
  render(<Current />);
  localStorage.setItem("dk-theme", "dark");
  act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "dk-theme" })));
  expect(screen.getByRole("status").textContent).toBe("dark");
});
