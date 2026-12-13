import js from "@eslint/js";
import nextConfigPlugin from "next/config";
import tseslint from "typescript-eslint";

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...nextConfigPlugin.createESLintConfigs({
    // Next.js flat config helper
  }),
  {
    ignores: [
      ".next/",
      "node_modules/",
      "coverage/",
      "public/pdfjs/",
      "public/join/",
      "tokens.local.txt",
    ],
  },
);