import { defineConfig } from "@playwright/test";

/**
 * Pure unit specs: no browser, no webServer, no Supabase.
 * Run with `pnpm test:unit`.
 */
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts$/,
  reporter: "list",
});
