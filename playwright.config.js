import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.smoke.spec.js',
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: {timeout: 10_000},
  reporter: [['list', {printSteps: true}], ['html', {open: 'never'}]],
  use: {
    baseURL: process.env.SMOKE_TEST_BASE_URL || 'https://og-tazik.github.io/My-wardrobe/',
    browserName: 'chromium',
    // The login form and the authenticated page expose account details.
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
