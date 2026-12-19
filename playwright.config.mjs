import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_PORT || 3000);
const baseURL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${port}`;

const e2eEnv = {
  ...process.env,
  TZ: 'Europe/Berlin',
  DATABASE_SSL: process.env.DATABASE_SSL || 'disable',
  APP_URL: process.env.APP_URL || baseURL,
  SCHULVEREIN_E2E: '1',
  JOIN_SEAL_SECRET: process.env.JOIN_SEAL_SECRET || 'playwright-join-seal',
  MEMBER_DATA_KEY: process.env.MEMBER_DATA_KEY || 'AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM=',
  PG_POOL_MAX: process.env.PG_POOL_MAX || '5',
};

delete e2eEnv.ALTCHA_HMAC_KEY;
delete e2eEnv.MAIL_HOST;
delete e2eEnv.MAIL_USER;
delete e2eEnv.MAIL_PASSWORD;
delete e2eEnv.MAIL_FROM;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    extraHTTPHeaders: { 'x-vercel-ip-country': 'DE' },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx next start --hostname 127.0.0.1 --port ${port}`,
    url: `${baseURL}/beitritt`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: e2eEnv,
  },
});
