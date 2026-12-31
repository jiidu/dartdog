import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // The camera test depends on frame timing, so do not load every core.
  workers: 2,
  use: { baseURL: 'http://localhost:8080' },
  webServer: {
    command: 'npm start',
    url: 'http://localhost:8080',
    reuseExistingServer: true,
  },
});
