import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const url = pathToFileURL('index.html').href
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const issues = new WeakMap<Page, string[]>()
const demo = async (p: Page) => {
  await button(p, '试用示例班级').click()
}
test.beforeEach(async ({ page }) => {
  const failures: string[] = []
  issues.set(page, failures)
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) failures.push(r.url())
  })
  page.on('pageerror', (e) => failures.push(e.message))
  await page.goto(url)
  await expect(page.getByText('欢迎来到课堂宠物园')).toBeVisible()
})
test.afterEach(async ({ page }) => {
  expect(issues.get(page)).toEqual([])
})
test('offline, bulk scoring, confirmation, query filter, custom rule and undo', async ({ page }) => {
  await button(page, '录入名单').click()
  await page.getByRole('textbox').fill('星星\n阳阳\n小叶\n星星')
  await page.getByRole('button', { name: /加入「/ }).click()
  await expect(page.locator('.tile')).toHaveCount(3)
  await button(page, '批量打分').click()
  await button(page, '全选').click()
  await page.getByRole('button', { name: /回答正确/ }).click()
  await expect(page.locator('.tileBody>span')).toHaveText(['10', '10', '10'])
  await page.getByRole('searchbox').fill('星')
  await expect(page.locator('.multi')).toContainText('筛选外 2 人')
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: /迟到早退/ }).click()
  await expect(page.locator('.tileBody>span')).toHaveText('10')
  await button(page, '只选结果').click()
  await button(page, '编辑规则').click()
  await page.getByLabel('分值 1', { exact: true }).fill('18')
  await button(page, '保存规则').click()
  await page.getByRole('button', { name: /积极发言/ }).click()
  await expect(page.locator('.tileBody>span')).toHaveText('28')
  await button(page, '撤销').click()
  await page.reload()
  await expect(page.locator('.tileBody>span')).toHaveText(['10', '10', '10'])
  await expect(page.locator('.rules button').first()).toContainText('+18')
})
test('adoption, purchase, immediate hatch, undo and reload', async ({ page }) => {
  await demo(page)
  await page.locator('.tile').filter({ hasText: '安安' }).click()
  await button(page, '查看宠物').click()
  await button(page, '领养翠叶蛋').click()
  const snack = page.getByRole('button', { name: /能量零食/ })
  await snack.click()
  await expect(page.locator('.stageInfo')).toContainText('25 / 30')
  await snack.click()
  await expect(page.locator('.stageInfo')).toContainText('芽芽幼兔')
  await expect(page.locator('.stageInfo')).toContainText('20 / 100')
  await expect(snack).toBeDisabled()
  await button(page, '撤销').click()
  await expect(page.locator('.stageInfo')).toContainText('25 / 30')
  await snack.click()
  await page.reload()
  await button(page, '宠物乐园').click()
  await page.getByLabel('选择学生').selectOption({ label: '安安' })
  await expect(page.locator('.stageInfo')).toContainText('20 / 100')
  await expect(page.locator('.picker')).toContainText('2 可用分')
})
test('class switching, JSON import and CSV export', async ({ page }) => {
  await demo(page)
  await button(page, '数据备份').click()
  const dl = page.waitForEvent('download')
  await button(page, '导出全部班级 JSON').click()
  const payload = await readFile(await (await dl).path())
  expect(JSON.parse(payload.toString()).rooms).toHaveLength(2)
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByRole('alert')).toContainText('无法读取')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: payload })
  await button(page, '确认导入').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('示例班级 (2)')
  await button(page, '排行榜').click()
  const csv = page.waitForEvent('download')
  await button(page, '导出 CSV').click()
  expect(await readFile(await (await csv).path(), 'utf8')).toContain('累计积分')
  await page.getByTitle('管理或切换班级').click()
  await expect(page.locator('.classList button')).toHaveCount(4)
  await page.locator('.classList button').first().click()
  await expect(page.getByText('欢迎来到课堂宠物园')).toBeVisible()
})
test('legacy data stays untouched, names display as text and 2D fallback works', async ({ page }) => {
  const data = JSON.stringify({
    students: [
      {
        name: '<b>昵称</b>',
        id: 'old',
        totalScore: 51,
        spendable: 11,
        pet: { speciesId: 'star', exp: 28, stageIndex: 0 },
      },
    ],
    logs: [],
  })
  await page.evaluate((old) => localStorage.setItem('classPetGarden_v3', old), data)
  await page.addInitScript(() => {
    const old = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...args: unknown[]) {
        return kind.startsWith('webgl') ? null : Reflect.apply(old, this, [kind, ...args])
      },
    })
  })
  await page.reload()
  await expect(page.locator('.tile')).toContainText('<b>昵称</b>')
  await button(page, '宠物乐园').click()
  await expect(page.locator('.fallback')).toBeVisible()
  await page.getByRole('button', { name: /能量零食/ }).click()
  await expect(page.locator('.stageInfo')).toContainText('星翼幼龙')
  expect(await page.evaluate(() => localStorage.getItem('classPetGarden_v3'))).toBe(data)
})
test('small-screen navigation has no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await demo(page)
  await page.locator('.tile').first().click()
  await page.locator('.jump').click()
  for (const tab of ['课堂打分', '宠物乐园', '排行榜', '成长记录']) {
    await button(page, tab).click()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      tab,
    ).toBeTruthy()
  }
})

test('roll call cycles through students and a hidden single selection cannot receive points', async ({
  page,
}) => {
  await button(page, '录入名单').click()
  await page.getByRole('textbox').fill('星星、阳阳、小叶')
  await page.getByRole('button', { name: /加入「/ }).click()
  const names = new Set()
  for (let i = 0; i < 3; i++) {
    await button(page, '随机点名').click()
    names.add(await page.locator('.chosen strong').innerText())
  }
  expect(names.size).toBe(3)
  await page.getByRole('searchbox').fill('没有这个同学')
  await expect(page.getByRole('button', { name: /回答正确/ })).toBeDisabled()
  await page.getByRole('searchbox').fill('阳')
  await button(page, '随机点名').click()
  await expect(page.locator('.chosen strong')).toHaveText('阳阳')
})

test('a stale tab cannot overwrite another copy of the saved class', async ({ page }) => {
  await demo(page)
  await page.locator('.tile').first().click()
  const newer = await page.evaluate(() => {
    const key = 'classPetGarden_v4'
    const g = JSON.parse(localStorage.getItem(key)!)
    g.rooms[1].name = '另一页面保存的班级'
    localStorage.setItem(key, JSON.stringify(g))
    return localStorage.getItem(key)
  })
  await page.getByRole('button', { name: /积极发言/ }).click()
  await expect(page.getByText(/另一页面已更改数据/)).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('classPetGarden_v4'))).toBe(newer)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('另一页面保存的班级')
})
