// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const here = import.meta.dirname;
const docs = resolve(here, "../../../../docs");
const brand = resolve(here, "../brand");
const read = (path: string) => readFileSync(path, "utf8");

const tokens = read(resolve(here, "design-tokens.css"));
const theme = read(resolve(here, "theme.css"));

async function build(classes: string[]) {
  const require = createRequire(import.meta.url);
  const compiler = await compile('@import "tailwindcss"; @import "./theme.css";', {
    base: here,
    loadStylesheet: async (id, base) => {
      const path =
        id === "tailwindcss" ? require.resolve("tailwindcss/index.css") : resolve(base, id);
      return { path, base: dirname(path), content: read(path) };
    },
  });
  return compiler.build(classes);
}

describe("imported design files", () => {
  it("match docs/ (if not, run: pnpm -C frontend import:design)", () => {
    const source = read(resolve(docs, "design-tokens.css"));
    const withoutFonts = source.replace(/@font-face\s*\{[^}]*\}\n/g, "");
    expect(withoutFonts).not.toBe(source);
    expect(tokens).toBe(withoutFonts);

    const names = readdirSync(resolve(docs, "brand")).filter((name) => !name.startsWith("."));
    expect(readdirSync(brand).sort()).toEqual(names.sort());
    for (const name of names) {
      const same = readFileSync(resolve(docs, "brand", name)).equals(
        readFileSync(resolve(brand, name)),
      );
      expect(same, name).toBe(true);
    }
  });

  it("leave font loading to next/font", () => {
    expect(tokens).not.toContain("@font-face");
  });
});

describe("Tailwind theme", () => {
  it("points only at tokens that exist", () => {
    const defined = new Set([...tokens.matchAll(/(--[\w-]+):/g)].map((match) => match[1]));
    const used = [...theme.matchAll(/var\((--[\w-]+)\)/g)].map((match) => match[1]);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((name) => !defined.has(name))).toEqual([]);
  });

  it("maps every semantic colour", () => {
    const light = tokens.match(/:root, \[data-theme='light'\] \{([^}]*)\}/)?.[1] ?? "";
    const colours = [...light.matchAll(/--([\w-]+): (?:#|rgba)/g)].map((match) => match[1]);
    expect(colours).toHaveLength(29);
    for (const name of colours) expect(theme).toContain(`--color-${name}: var(--${name});`);
  });

  it("uses the same breakpoints as the tokens", () => {
    for (const size of ["sm", "md", "lg", "xl"]) {
      const value = tokens.match(new RegExp(`--bp-${size}: (\\w+);`))?.[1];
      expect(theme).toContain(`--breakpoint-${size}: ${value};`);
    }
  });

  it("builds utilities that follow the tokens, so dark mode works", async () => {
    const css = await build([
      "bg-primary",
      "text-on-primary",
      "p-6",
      "rounded-md",
      "shadow-sm",
      "font-display",
      "text-heading-1",
      "max-w-narrow",
      "aspect-product",
      "ease-out",
      "duration-reveal",
      "z-drawer",
      "md:p-8",
    ]);
    for (const rule of [
      "background-color: var(--primary)",
      "color: var(--on-primary)",
      "border-radius: var(--radius-md)",
      "var(--shadow-sm)",
      "font-family: var(--font-display)",
      "font-size: var(--heading-1-size)",
      "var(--heading-1-line)",
      "var(--heading-1-weight)",
      "max-width: var(--container-narrow)",
      "aspect-ratio: var(--product-ratio)",
      "var(--ease-out)",
      "var(--motion-reveal)",
      "z-index: var(--z-drawer)",
      "768px",
    ]) {
      expect(css).toContain(rule);
    }
  });

  it("never redefines a token as itself", async () => {
    const css = await build(["font-sans", "shadow-sm", "rounded-md", "ease-out", "max-w-max"]);
    expect([...css.matchAll(/(--[\w-]+):\s*var\(\1\)/g)].map((match) => match[0])).toEqual([]);
  });

  it("drops Tailwind's own palette", async () => {
    const css = await build(["bg-red-500", "text-white", "rounded-3xl", "shadow-2xl"]);
    expect(css).not.toMatch(/\.(bg-red-500|text-white|rounded-3xl|shadow-2xl)/);
  });
});
