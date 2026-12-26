// Real-layout checks (issue #485). Vitest does not run these: happy-dom does no layout.
// `npm run test:layout` builds nothing; run `npm run build` first. CI job: `layout`.
import { defineConfig } from '@playwright/test'

const PORT = 4173

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.js',
  timeout: 120_000,
  // Each test opens its own page and shares nothing.
  fullyParallel: true,
  workers: process.env.CI ? 2 : 6,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/all`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
