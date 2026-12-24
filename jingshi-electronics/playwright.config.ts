import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

if (!process.env.TEST_SITE)
  throw new Error("请使用 npm run test:e2e 启动隔离的测试站点");
const edge =
  process.platform === "win32" &&
  existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe");
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  timeout: 90_000,
  expect: { timeout: 15000 },
  workers: 1,
  reporter: "list",
  use: {
    locale: "zh-CN",
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 950 },
    baseURL: process.env.TEST_SITE,
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium", channel: edge ? "msedge" : undefined },
    },
    ...(process.env.CROSS_BROWSER
      ? [
          { name: "firefox", use: { browserName: "firefox" as const } },
          { name: "webkit", use: { browserName: "webkit" as const } },
        ]
      : []),
  ],
});
