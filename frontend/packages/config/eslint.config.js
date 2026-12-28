import next from "eslint-config-next";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

const hex = "#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b";
const physicalClass =
  "(^|[\\s:!])-?((m|p|scroll-m|scroll-p|border-|rounded-)[lr]|rounded-[tb][lr]|left|right)(-|\\s|$)|(^|[\\s:])(text|float|clear)-(left|right)\\b";
const physicalStyle =
  "^((margin|padding|border|scrollMargin|scrollPadding)(Left|Right).*|border(Top|Bottom)(Left|Right)Radius)$";

const hexMessage = "Use a semantic token, not a hex colour.";
const physicalMessage = "Use the logical form (ms-, pe-, start-, text-start) so Arabic mirrors.";

const noPhysicalSides = [
  {
    selector: `JSXAttribute[name.name='className'] Literal[value=/${physicalClass}/]`,
    message: physicalMessage,
  },
  {
    selector: `JSXAttribute[name.name='className'] TemplateElement[value.raw=/${physicalClass}/]`,
    message: physicalMessage,
  },
  { selector: `Property[key.name=/${physicalStyle}/]`, message: physicalMessage },
  {
    selector: "JSXAttribute[name.name='style'] Property[key.name=/^(left|right)$/]",
    message: physicalMessage,
  },
];
const noHex = [
  { selector: `Literal[value=/${hex}/]`, message: hexMessage },
  { selector: `TemplateElement[value.raw=/${hex}/]`, message: hexMessage },
];

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/*.min.js",
      "**/.next/**",
      "**/.turbo/**",
      "**/next-env.d.ts",
      "**/playwright-report/**",
      "**/test-results/**",
      "packages/api-client/src/schema.d.ts",
    ],
  },
  ...next,
  ...tseslint.configs.strict,
  {
    settings: { next: { rootDir: ["apps/*/"] } },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      // Only the App Router is used, so there is no pages folder to look in.
      "@next/next/no-html-link-for-pages": "off",
      // Meant for the pages folder: the App Router does use <head> in its root layout.
      "@next/next/no-head-element": "off",
    },
  },
  {
    files: ["{apps,packages}/**/*.{ts,tsx}"],
    rules: { "no-restricted-syntax": ["error", ...noHex, ...noPhysicalSides] },
  },
  {
    // Product colours shown as data, and the tokens themselves.
    files: ["packages/ui/tokens/**", "packages/ui/gallery/sample-data.ts"],
    rules: { "no-restricted-syntax": ["error", ...noPhysicalSides] },
  },
  {
    // Its settings have to be made before the first schema is.
    files: ["apps/dashboard/**/*.{ts,tsx}"],
    ignores: ["apps/dashboard/lib/zod.ts"],
    rules: {
      "no-restricted-imports": ["error", { name: "zod", message: 'Import z from "@/lib/zod".' }],
    },
  },
  {
    // Tools read these files by their default export.
    files: ["**/*.config.{js,ts}"],
    rules: { "import/no-anonymous-default-export": "off" },
  },
  prettier,
);
