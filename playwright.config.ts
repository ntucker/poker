import { defineConfig } from '@playwright/test';

/**
 * The layout check: opens the exported site (`yarn export:web` first) in a
 * real browser at phone and desktop sizes, in both color schemes.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:8123',
    // A machine with its own Chromium (not Playwright's download) names it here.
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: 'expo serve --port 8123',
    url: 'http://localhost:8123',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: 'phone-small',
      use: { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true },
    },
    {
      name: 'phone',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      name: 'phone-large',
      use: { viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true },
    },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
});
