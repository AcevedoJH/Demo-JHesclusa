import { defineConfig } from "@playwright/test";

// Configuration of the end-to-end tests (a real browser is run).
// It uses the Chrome already installed on the system (channel "chrome"): no browsers need to be downloaded.
export default defineConfig({
  testDir: "./e2e",
  // Starts the already built application (npm run build first) and waits for it to respond.
  webServer: {
    command: "npm run start -- -p 3100",
    url: "http://localhost:3100/login",
    reuseExistingServer: true,
    timeout: 60_000,
  },
  use: {
    baseURL: "http://localhost:3100",
    channel: "chrome",
    // No trace recordings by default (they use CPU); they are enabled when debugging a failure.
    trace: "off",
  },
});
