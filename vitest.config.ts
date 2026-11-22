import { resolve } from "node:path";

import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [solid() as never],
  resolve: {
    alias: { "~": resolve(process.cwd(), "src") },
  },
  test: {
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    projects: [
      {
        extends: true,
        resolve: { conditions: ["development", "browser"] },
        test: {
          name: "client",
          environment: "jsdom",
          include: ["src/**/*.{test,spec}.{ts,tsx}"],
          exclude: ["src/**/*.server.test.ts"],
        },
      },
      {
        extends: true,
        resolve: { conditions: ["node", "development"] },
        test: { name: "server", environment: "node", include: ["src/**/*.server.test.ts"] },
      },
    ],
  },
});
