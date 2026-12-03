import { transformWithEsbuild } from "vite"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [
    {
      name: "js-as-jsx",
      async transform(code, id) {
        if (id.endsWith(".css")) return { code: "export default {}" }
        if (!/[/\\](app|components)[/\\].*\.js$/.test(id)) return null
        return transformWithEsbuild(code, id, { loader: "jsx", jsx: "automatic" })
      },
    },
  ],
  test: {
    environment: "node",
    testTimeout: 20000,
    setupFiles: ["./tests/setup.js"],
    include: ["tests/**/*.test.js"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: [
        "app/**/*.{js,mjs}",
        "components/**/*.js",
        "lib/**/*.{js,mjs}",
        "middleware.js",
        "next.config.mjs",
      ],
      exclude: ["components/NewApplicationNotice.js"],
      thresholds: {
        lines: 100,
        branches: 100,
        functions: 100,
        statements: 100,
      },
    },
  },
})
