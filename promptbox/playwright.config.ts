import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const edge =
  process.platform === 'win32' &&
  existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 45000,
  workers: 2,
  reporter: 'list',
  use: {
    offline: true,
    locale: 'zh-CN',
    viewport: { width: 1440, height: 920 },
    screenshot: 'only-on-failure',
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', channel: edge ? 'msedge' : undefined } },
    ...(process.env.CROSS_BROWSER
      ? [
          { name: 'firefox', use: { browserName: 'firefox' as const } },
          { name: 'webkit', use: { browserName: 'webkit' as const } },
        ]
      : []),
  ],
})
