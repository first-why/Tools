import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'

const url = pathToFileURL('LocalTool.html').href
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const open = async (page: Page, id: string) => {
  await page.goto(url + '#' + id)
  await expect(page.locator('.workspace')).toHaveAttribute('data-tool', id)
}

const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const problems: string[] = []
  errors.set(page, problems)
  page.on('request', (req) => {
    if (/^https?:/i.test(req.url())) problems.push(req.url())
  })
  page.on('pageerror', (e) => problems.push(e.message))
})
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]))

test('Markdown preview, rich clipboard formatting and document export work offline', async ({
  page,
}) => {
  await open(page, 'markdown')
  const text =
    '# 测试推文\n\n## 二级标题\n\n正文 **重点**\n\n> 引用\n\n![图](https://example.org/x.jpg)\n\n<img src=x>'
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'post.md', mimeType: 'text/markdown', buffer: Buffer.from(text) })
  await expect(page.locator('textarea')).toHaveValue(text)
  await expect(page.locator('.preview strong')).toHaveText('重点')
  await expect(page.locator('.preview img')).toHaveCount(0)
  await expect(page.locator('.preview blockquote')).toContainText('引用')
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'HTML').click()])
  const result = await readFile(await file.path(), 'utf-8')
  expect(result).toContain('二级标题')
  expect(result).toContain('border-left')
  expect(result).not.toContain('example.org')
  // Intercept clipboard writes to keep the test independent of the user's clipboard.
  await page.evaluate(() => {
    Object.defineProperty(window, 'ClipboardItem', {
      configurable: true,
      value: class {
        data: Record<string, Blob>
        constructor(data: Record<string, Blob>) {
          this.data = data
        }
      },
    })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        write: async (items: { data: Record<string, Blob> }[]) => {
          document.body.dataset.copied = await items[0].data['text/html'].text()
        },
      },
    })
  })
  await button(page, '复制富文本').click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', /strong>重点/)
})

test('dedupe settings, live diff and mixed-language counts', async ({ page }) => {
  await open(page, 'dedupe')
  await page.locator('textarea').first().fill('A\nA\na\n\n B ')
  await expect(page.locator('textarea').last()).toHaveValue('A\na\nB')
  await page.getByText('忽略大小写').click()
  await expect(page.locator('textarea').last()).toHaveValue('A\nB')
  await open(page, 'diff')
  await page.locator('textarea').first().fill('apple\npear\nbanana')
  await page.locator('textarea').last().fill('apple\norange\nbanana')
  await expect(page.locator('.diff-view .removed')).toContainText('pear')
  await expect(page.locator('.diff-view .added')).toContainText('orange')
  await open(page, 'count')
  await page.locator('textarea').fill('今天 hello-world 12\n👩‍💻')
  await expect(page.locator('.stats strong').nth(1)).toHaveText('2')
  await expect(page.locator('.stats strong').nth(2)).toHaveText('1')
  await expect(page.locator('.stats strong').nth(3)).toHaveText('2')
  await expect(page.locator('.stats strong').nth(4)).toHaveText('2')
})

test('JSON validation, minification, signed timestamps and date input', async ({ page }) => {
  await open(page, 'json')
  const input = page.locator('textarea').first()
  const output = page.locator('textarea').last()
  await input.fill('{]')
  await button(page, '格式化').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await input.fill('{ "id": 9223372036854775807 }')
  await button(page, '格式化').click()
  await expect(output).toHaveValue('{\n  "id": 9223372036854775807\n}')
  await button(page, '压缩').click()
  await expect(output).toHaveValue('{"id":9223372036854775807}')
  await open(page, 'time')
  await page.getByLabel('Unix 时间戳').fill('-1')
  await expect(page.locator('.value-list')).toContainText('1969-12-31T23:59:59.000Z')
  await page.getByLabel('Unix 时间戳').fill('1701234567890')
  await expect(page.locator('.value-list')).toContainText(new Date(1701234567890).toISOString())
  await page.locator('[type=datetime-local]').fill('2024-01-01T08:00:00.123')
  await expect(page.getByLabel('Unix 时间戳')).toHaveValue('1704067200123')
})

test('UTF-8 and binary Base64, URL encoding and invalid escapes', async ({ page }) => {
  await open(page, 'base64')
  const input = page.locator('textarea').first()
  const output = page.locator('textarea').last()
  const text = '离线🌏 + / ?'
  await input.fill(text)
  await button(page, '编码').click()
  await expect(output).toHaveValue(Buffer.from(text).toString('base64'))
  await button(page, '交换').click()
  await button(page, '解码').click()
  await expect(output).toHaveValue(text)
  await page.locator('select').selectOption('file')
  const bytes = Buffer.from([0, 1, 127, 255, 3, 4])
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'input.dat', buffer: bytes, mimeType: 'application/octet-stream' })
  await button(page, '编码').click()
  await expect(output).toHaveValue(bytes.toString('base64'))
  await page.locator('select').selectOption('binary')
  await input.fill(bytes.toString('base64'))
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, '解码并下载').click()])
  expect(await readFile(await file.path())).toEqual(bytes)
  await open(page, 'url')
  await input.fill(text)
  await button(page, '编码').click()
  await expect(output).toHaveValue(encodeURIComponent(text))
  await input.fill('%xxxx')
  await button(page, '解码').click()
  await expect(page.getByRole('alert')).toBeVisible()
})

test('random password choices do not persist, RGB and HSL conversion', async ({ page }) => {
  await open(page, 'password')
  const result = page.locator('.password')
  const first = await result.innerText()
  expect(first).toHaveLength(20)
  await button(page, '重新生成').click()
  await expect(result).not.toHaveText(first)
  await page.getByText('大写字母 A–Z').click()
  await page.getByText('小写字母 a–z').click()
  await page.getByText('特殊符号 !@#').click()
  await expect(result).toHaveText(/^[2-9]{20}$/)
  const stored = await page.evaluate(() => JSON.stringify(localStorage))
  expect(stored).not.toContain(first)
  await open(page, 'color')
  const color = page.locator('.field input')
  await color.fill('#ff0000')
  await expect(page.locator('.value-list')).toContainText('rgb(255, 0, 0)')
  await color.fill('hsl(120, 100%, 50%)')
  await expect(page.locator('.value-list')).toContainText('#00FF00')
  await color.fill('rgb(0, 0, 255)')
  await expect(page.locator('.value-list')).toContainText('#0000FF')
  await color.fill('rgb(0, 0, 256)')
  await expect(page.getByRole('alert')).toBeVisible()
})

test('mobile navigation and narrow layouts for all tools in both languages', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 790 })
  await page.goto(url)
  await button(page, '打开菜单').click()
  await page.locator('.mobile-side .nav-item').filter({ hasText: '图片处理' }).click()
  await expect(page.locator('article')).toHaveCount(5)
  await page.goto(url + '#all')
  await expect(page.locator('article')).toHaveCount(20)
  const links = await page
    .locator('article a')
    .evaluateAll((els) => els.map((el) => (el as HTMLAnchorElement).hash))
  for (const lang of ['zh-CN', 'en']) {
    if (lang === 'en') await page.getByTitle('Switch to English').click()
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    for (const hash of ['#all', ...links]) {
      await page.goto(url + hash)
      if (hash !== '#all')
        await expect(page.locator('.workspace')).toHaveAttribute('data-tool', hash.slice(1))
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect.soft(extra, lang + ' ' + hash).toBeLessThanOrEqual(0)
    }
  }
})
