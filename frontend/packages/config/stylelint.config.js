const physicalSides = [
  "/^(margin|padding|border|scroll-margin|scroll-padding)-(left|right)/",
  "/^border-(top|bottom)-(left|right)-radius$/",
  "left",
  "right",
];

/** @type {import("stylelint").Config} */
export default {
  extends: ["stylelint-config-standard"],
  // Copied from docs/ by "import:design".
  ignoreFiles: ["**/packages/ui/tokens/design-tokens.css"],
  rules: {
    "color-no-hex": [
      true,
      { message: "Use a semantic token such as var(--primary), not a hex colour." },
    ],
    "property-disallowed-list": [
      physicalSides,
      {
        message: (name) =>
          `Use the logical (inline-start/end) form of "${name}" so Arabic mirrors.`,
      },
    ],
    "declaration-property-value-disallowed-list": [
      { "/^(text-align|float|clear)$/": ["left", "right"] },
      { message: "Use start or end, not left or right, so Arabic mirrors." },
    ],
    // Tailwind 4 directives.
    "at-rule-no-unknown": [
      true,
      {
        ignoreAtRules: [
          "theme",
          "source",
          "utility",
          "variant",
          "custom-variant",
          "apply",
          "reference",
        ],
      },
    ],
    "import-notation": "string",
  },
  overrides: [
    {
      // The only style sheets where raw colours are allowed.
      files: ["**/packages/ui/tokens/**/*.css"],
      rules: {
        "color-no-hex": null,
        // Tailwind's own names, such as --text-body--line-height.
        "custom-property-pattern": null,
        "custom-property-empty-line-before": null,
      },
    },
  ],
};
