/** @type {import('stylelint').Config} */
export default {
  extends: [
    "stylelint-config-standard",
    "stylelint-config-css-modules",
    "stylelint-config-recess-order",
  ],
  plugins: ["stylelint-declaration-strict-value"],
  ignoreFiles: ["dist/**", "src/gen/**", "vendor/**"],
  rules: {
    "no-descending-specificity": null,
    "custom-property-empty-line-before": null,
    "property-no-vendor-prefix": null,
    "value-no-vendor-prefix": null,
    "selector-no-vendor-prefix": null,
    "media-feature-name-no-vendor-prefix": null,
    "media-feature-range-notation": "prefix",
    "selector-class-pattern": [
      "^([a-z][a-z0-9]*(-[a-z0-9]+)*|m-[a-z0-9-]+(__[a-z0-9-]+)?(--[a-z0-9-]+)?)$",
      {
        message: (selector) => `Expected class selector "${selector}" to be kebab-case (or miuix-vue m-* BEM)`,
      },
    ],

    "color-no-hex": true,
    "scale-unlimited/declaration-strict-value": [
      ["font-size", "font-weight", "z-index", "/gap$/", "/^padding/", "/^margin/"],
      {
        ignoreValues: [
          "0", "auto", "inherit", "initial", "unset", "revert",
          "none", "normal", "max-content", "min-content", "fit-content",
        ],
        disableFix: true,
      },
    ],
  },
  overrides: [
    {
      files: ["src/styles/globals.css", "src/styles/fonts.css", "src/styles/fonts-system.css"],
      rules: {
        "color-no-hex": null,
        "import-notation": null,
        "scale-unlimited/declaration-strict-value": null,
      },
    },
  ],
};
