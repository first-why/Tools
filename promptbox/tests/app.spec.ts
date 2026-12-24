import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
const url = pathToFileURL('PromptBox.html').href
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const blocked = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const issues: string[] = []
  blocked.set(page, issues)
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) issues.push(req.url())
  })
  page.on('pageerror', (e) => issues.push(e.message))
  await page.goto(url)
  await expect(page.locator('article')).toHaveCount(12)
})
test.afterEach(async ({ page }) => expect(blocked.get(page)).toEqual([]))
test('built ZIP only contains the standalone app', async () => {
  const zip = unzipSync(await readFile('PromptBox.zip'))
  expect(Object.keys(zip)).toEqual(['PromptBox.html'])
  expect(Buffer.from(zip['PromptBox.html']).equals(await readFile('PromptBox.html'))).toBeTruthy()
})
test('use template, copy without persisting fill-in data and export text', async ({ page }) => {
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (s: string) => {
          document.body.dataset.testCopy = s
        },
      },
    }),
  )
  await page.getByRole('textbox', { name: '主题', exact: true }).fill('私密数据-test')
  await expect(page.getByTestId('preview')).toContainText('私密数据-test')
  await button(page, '复制提示词').click()
  expect(await page.locator('body').getAttribute('data-test-copy')).toContain('私密数据-test')
  const [dl] = await Promise.all([page.waitForEvent('download'), button(page, 'TXT').click()])
  const result = await readFile(await dl.path(), 'utf8')
  expect(result).toContain('私密数据-test')
  expect(result).not.toContain('{{')
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('私密数据-test')
  await page.locator('nav button').filter({ hasText: '最近使用' }).first().click()
  await expect(page.locator('article')).toHaveCount(1)
})
test('new, update, search, favorite, trash and restore', async ({ page }) => {
  await button(page, '新建提示词').click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('标题').fill('开源助手')
  await modal.getByLabel('分类').fill('开源整合')
  await modal.getByLabel('标签').fill('开源, release')
  await modal.getByLabel('提示词内容').fill('写 {{主题|A}} 的简介，标题含 {{主题}}')
  await button(page, '保存提示词').click()
  await expect(page.getByTestId('preview')).toHaveText('写 A 的简介，标题含 A')
  await page.getByRole('textbox', { name: '主题', exact: true }).fill('B')
  await expect(page.getByTestId('preview')).toHaveText('写 B 的简介，标题含 B')
  await page.getByTitle('编辑提示词').click()
  await modal.getByLabel('标题').fill('新项目')
  await button(page, '保存提示词').click()
  await page.getByTitle('加入收藏').last().click()
  await page.reload()
  await page.locator('input[type=search]').fill('release')
  await expect(page.locator('article')).toHaveCount(1)
  await expect(page.locator('.detail-title h2')).toHaveText('新项目')
  await page.getByTitle('更多操作').click()
  await button(page, '移至回收站').click()
  await page.locator('nav button').filter({ hasText: '回收站' }).first().click()
  await button(page, '恢复').click()
  await page.locator('nav button').filter({ hasText: '我的收藏' }).click()
  await expect(page.locator('article')).toHaveCount(1)
  await page.locator('nav button').filter({ hasText: '开源整合' }).click()
  await expect(page.locator('article')).toHaveCount(1)
})
test('backup recovery, validation and category migration', async ({ page }) => {
  await button(page, '备份与导入').click()
  const [backup] = await Promise.all([
    page.waitForEvent('download'),
    button(page, '导出 JSON 备份').click(),
  ])
  const data = JSON.parse(await readFile(await backup.path(), 'utf8'))
  expect(data.cards.length).toBe(12)
  await page.getByTitle('管理分类').click()
  await page.getByTitle('删除 内容创作').click()
  await button(page, '迁移并删除').click()
  await page.getByTitle('关闭', { exact: true }).click()
  await expect(page.locator('.categories button')).toHaveCount(5)
  await page.locator('input[type=file]').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await button(page, '合并导入').click()
  await expect(page.locator('.categories button')).toHaveCount(6)
  await expect(page.locator('article')).toHaveCount(14)
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByRole('status')).toContainText('导入失败')
  await expect(page.locator('article')).toHaveCount(14)
})
test('a delayed clipboard permission response does not roll back a newer edit', async ({ page }) => {
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: () =>
          new Promise<void>((resolve) =>
            window.addEventListener('test-copied', () => resolve(), { once: true }),
          ),
      },
    }),
  )
  await button(page, '复制提示词').click()
  await page.locator('.detail-title').getByTitle('加入收藏').click()
  await page.evaluate(() => window.dispatchEvent(new Event('test-copied')))
  await expect(page.getByRole('status')).toHaveText('已复制提示词')
  await expect(page.locator('.detail-title').getByTitle('取消收藏')).toBeVisible()
})
test('mobile, required fill-in and dark theme', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.locator('article .card-content').nth(1).click()
  await button(page, '复制提示词').click()
  await expect(page.getByRole('status')).toContainText('请填写')
  await button(page, '返回列表').click()
  await button(page, '打开菜单').click()
  await page.getByRole('dialog').getByTitle('切换主题').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})
