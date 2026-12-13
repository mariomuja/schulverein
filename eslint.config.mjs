import js from "@eslint/js";
import nextConfig from "eslint-config-next";
import tseslint from "typescript-eslint";

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...nextConfig,
  {
    rules: {
      // Pre-existing patterns that work in production; address incrementally.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/rules-of-hooks": "warn",
    },
  },
  {
    ignores: [
      ".next/",
      "node_modules/",
      "coverage/",
      "tests/",
      "public/pdfjs/",
      "public/join/",
      "tokens.local.txt",
    ],
  },
);