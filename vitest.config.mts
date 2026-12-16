import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // The same "@/…" imports the app uses (tsconfig paths).
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Server modules import "server-only", which throws outside a React
      // server build; tests run them in plain Node.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Local, git-ignored: the QA team's repro tests (they fail on purpose
    // until a fix lands) and the mock preview.
    exclude: [...configDefaults.exclude, ".team/**", "dev-mocks/**"],
  },
});
