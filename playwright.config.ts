import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4399',
    viewport: { width: 375, height: 812 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command:
      'NODE_ENV=production PORT=4399 DB_PATH=/tmp/meepletable-e2e.sqlite ENABLE_RATE_LIMIT=0 node apps/server/dist/index.js',
    url: 'http://127.0.0.1:4399/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
