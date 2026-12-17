import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // For "@/" in the apps.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    include: ["{apps,packages}/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/.next/**"],
    // The sign-in tests count a lockout down second by second, which takes a while on a busy machine.
    testTimeout: 20_000,
    setupFiles: ["./vitest.setup.ts"],
  },
});
