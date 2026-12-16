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
    setupFiles: ["./vitest.setup.ts"],
  },
});
