import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Phase 7 launch check. Reads site config, content meta and env; writes docs/launch-status.md.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@content": fileURLToPath(new URL("./content", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/viva-eval/server-only-stub.ts", import.meta.url)),
    },
  },
  test: { include: ["tests/launch/**/*.launch.ts"], environment: "node" },
});
