import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.WEB_BASE ?? "https://app.localhost";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL,
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    trace: "retain-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    },
    {
      name: "webkit-ipad",
      testMatch: /(?:dialog-task-viewport|learner-editor-viewport|learner-task-(?:drafts|responsive)|markdown-code-diagrams|learner-reference-workspace|learner-submission-preview|ios-15-3-browser-compatibility|h5p-reload-compatibility|teacher-graph-viewport)\.spec\.ts/,
      use: { ...devices["iPad Pro 11 landscape"] }
    }
  ]
});
