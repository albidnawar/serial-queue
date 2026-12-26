import { defineConfig, devices } from "@playwright/test";

/** Needs `npm run db:local` running and a finished `npm run build`. */
const DATABASE_URL = "postgresql://postgres:postgres@localhost:54329/queue_test";

export default defineConfig({
  testDir: "e2e",
  // Every test shares today's queue, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  reporter: "list",
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } } }],
  webServer: {
    command: "npx next start -p 3100",
    url: "http://localhost:3100/board",
    env: { DATABASE_URL },
    reuseExistingServer: false,
  },
});
