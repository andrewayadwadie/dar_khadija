// Copies the design tokens and brand files from docs/ into this package.
// Run after a new export: pnpm -C frontend import:design
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const docs = resolve(import.meta.dirname, "../../../../docs");
const ui = resolve(import.meta.dirname, "..");

const brandFiles = [
  "logo-mark-transparent.png",
  "logo-full-on-pattern.png",
  "logo-full-outlined.png",
  "logo-mark-on-white.png",
  "pattern-background.png",
  "Lemonada-Variable.woff2",
  "Rubik-Variable.woff2",
  // The font licence requires its text to travel with the fonts.
  "OFL-Lemonada.txt",
  "OFL-Rubik.txt",
];

const missing = brandFiles.filter((name) => !existsSync(resolve(docs, "brand", name)));
if (missing.length > 0) {
  console.error(`Nothing was imported. Missing in docs/brand/: ${missing.join(", ")}`);
  process.exit(1);
}

// next/font loads the fonts, so the @font-face rules would load each one twice.
const source = readFileSync(resolve(docs, "design-tokens.css"), "utf8");
const tokens = source.replace(/@font-face\s*\{[^}]*\}\n/g, "");
if (tokens.includes("@font-face")) {
  console.error(
    "Nothing was imported. An @font-face rule in design-tokens.css was not understood.",
  );
  process.exit(1);
}

mkdirSync(resolve(ui, "tokens"), { recursive: true });
writeFileSync(resolve(ui, "tokens/design-tokens.css"), tokens);

rmSync(resolve(ui, "brand"), { recursive: true, force: true });
mkdirSync(resolve(ui, "brand"));
for (const name of brandFiles) {
  copyFileSync(resolve(docs, "brand", name), resolve(ui, "brand", name));
}

console.log(`Imported the design tokens and ${brandFiles.length} brand files.`);
