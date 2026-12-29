import { defineConfig } from "@playwright/test";
const target = process.env.TABLE_TEST_URL;
export default defineConfig({
  testDir: "./e2e",
  timeout: 90000,
  use: {
    baseURL: target || "http://127.0.0.1:8787",
    channel: process.env.PW_CHANNEL || undefined,
  },
  webServer: target
    ? undefined
    : {
        command: "pnpm start --port 8787",
        url: "http://127.0.0.1:8787",
        reuseExistingServer: !process.env.CI,
      },
});
