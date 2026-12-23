import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "src/tests",
  timeout: 20_000,
  reporter: "list",
  use: { trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "chrome", testMatch: "**/ui/*.spec.ts", use: {
      channel: "chrome", viewport: { width: 1440, height: 900 }, baseURL: "http://127.0.0.1:5187",
    } },
    { name: "electron", testMatch: "**/desktop/*.spec.ts" },
  ],
  webServer: {
    command: "node_modules/.bin/vite --host 127.0.0.1 --port 5187 --strictPort",
    url: "http://127.0.0.1:5187/src/tests/ui/index.html",
  },
});
