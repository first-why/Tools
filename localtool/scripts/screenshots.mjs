import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const edge =
  process.platform === 'win32' &&
  existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')
const browser = await chromium.launch({ channel: edge ? 'msedge' : undefined })
try {
  const page = await browser.newPage({
    offline: true,
    colorScheme: 'light',
    locale: 'zh-CN',
    reducedMotion: 'reduce',
    viewport: { width: 1440, height: 1240 },
    deviceScaleFactor: 1.5,
  })
  const app = pathToFileURL('LocalTool.html').href
  await page.goto(app)
  await page.locator('article').last().waitFor()
  const last = await page.locator('article').last().boundingBox()
  await page.setViewportSize({ width: 1440, height: Math.ceil(last.y + last.height + 32) })
  await page.screenshot({ path: 'docs/home.png', animations: 'disabled' })
  await page.goto(app + '#markdown')
  await page.getByText('载入示例').click()
  await page.setViewportSize({ width: 1240, height: 970 })
  await page.screenshot({ path: 'docs/editor.png', animations: 'disabled' })
} finally {
  await browser.close()
}
