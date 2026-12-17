import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Guide 10.5 evaluation. Uses VIVA_PROVIDER (fake or anthropic). With anthropic it makes
// one model call per sample, so it costs money: run it on purpose, not in CI.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@content": fileURLToPath(new URL("./content", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/viva-eval/server-only-stub.ts", import.meta.url)),
    },
  },
  test: { include: ["tests/viva-eval/**/*.eval.ts"], environment: "node", testTimeout: 15 * 60_000 },
});
