import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 90000,
  use: {
    baseURL: "http://127.0.0.1:8787",
    channel: process.env.PW_CHANNEL || undefined,
  },
  webServer: {
    command: "pnpm start --port 8787",
    url: "http://127.0.0.1:8787",
    reuseExistingServer: !process.env.CI,
  },
});
