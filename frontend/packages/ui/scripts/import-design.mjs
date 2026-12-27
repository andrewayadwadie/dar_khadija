// Copies the design tokens and brand files from docs/ into this package.
// Run after a new export: pnpm -C frontend import:design
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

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

// Browser icons must be square and small; the artwork itself is not changed.
const icons = resolve(ui, "icons");
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
mkdirSync(icons, { recursive: true });
await sharp(resolve(docs, "brand/logo-mark-transparent.png"))
  .resize(192, 192, { fit: "contain", background: clear })
  .png({ palette: true })
  .toFile(resolve(icons, "favicon.png"));
// iPhones show transparent parts in black, so this one has a white ground.
await sharp(resolve(docs, "brand/logo-mark-on-white.png"))
  .resize(180, 180)
  .png({ palette: true })
  .toFile(resolve(icons, "apple-touch-icon.png"));

// A ready-made preview also works while the image store is unavailable.
const surface = tokens.match(/--surface:\s*(#[a-f0-9]{6})/i)?.[1];
if (!surface) throw new Error("Missing light surface token");
writeFileSync(resolve(icons, "surface.json"), JSON.stringify({ surface }) + "\n");
const publicFolder = resolve(ui, "../../apps/storefront/public");
mkdirSync(publicFolder, { recursive: true });
// The artwork is square and its logo sits below the middle, between rows 427 and 974 of 1200.
await sharp(resolve(docs, "brand/logo-full-on-pattern.png"))
  .resize(1200, 1200)
  .extract({ left: 0, top: 385, width: 1200, height: 630 })
  .jpeg({ quality: 88 })
  .toFile(resolve(publicFolder, "share.jpg"));

console.log(`Imported the design tokens and ${brandFiles.length} brand files.`);
