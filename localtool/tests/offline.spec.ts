import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { unzipSync } from 'fflate'

const url = pathToFileURL('LocalTool.html').href

test('the published archive contains only the tested HTML file', async () => {
  const contents = unzipSync(await readFile('LocalTool.zip'))
  expect(Object.keys(contents)).toEqual(['LocalTool.html'])
  expect(Buffer.from(contents['LocalTool.html']).equals(await readFile('LocalTool.html'))).toBe(true)
})
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const open = async (page: Page, id: string) => {
  await page.goto(url + '#' + id)
  await expect(page.locator('.workspace')).toHaveAttribute('data-tool', id)
}
const pick = (page: Page) => page.locator('input[type=file]')
const problems = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const errors: string[] = []
  problems.set(page, errors)
  page.on('request', (req) => {
    if (/^https?:/i.test(req.url())) errors.push(req.url())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (
      msg.type() === 'error' &&
      /content.security.policy|refused to (?:load|execute)/i.test(msg.text())
    )
      errors.push(msg.text())
  })
  await page.goto(url)
  await expect(page.locator('article')).toHaveCount(20)
})
test.afterEach(async ({ page }) => expect(problems.get(page)).toEqual([]))

async function download(page: Page, name = '下载') {
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 9000 }),
    button(page, name).first().click({ timeout: 8000 }),
  ])
  return { buffer: await readFile(await file.path()), name: file.suggestedFilename() }
}

async function png(page: Page, name = 'photo.png', w = 320, h = 180, color = '#fc4257') {
  const data = await page.evaluate(
    ({ w, h, color }) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = color
      ctx.fillRect(0, 0, w, h)
      return canvas.toDataURL()
    },
    { w, h, color },
  )
  return { name, buffer: Buffer.from(data.split(',')[1], 'base64'), mimeType: 'image/png' }
}

async function inspectPng(page: Page, buffer: Uint8Array) {
  const url = 'data:image/png;base64,' + Buffer.from(buffer).toString('base64')
  return page.evaluate(async (src) => {
    const img = new Image()
    img.src = src
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    const pixels = ctx.getImageData(0, 0, img.width, img.height).data
    let different = 0
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 1] !== pixels[1]) different++
    return {
      w: img.width,
      h: img.height,
      top: Array.from(pixels.slice(0, 3)),
      end: Array.from(pixels.slice(-4, -1)),
      different,
    }
  }, url)
}

async function pdf(name: string, widths: number[]) {
  const doc = await PDFDocument.create()
  for (const w of widths) doc.addPage([w, 600])
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}
async function widths(buffer: Uint8Array) {
  return (await PDFDocument.load(buffer)).getPages().map((p) => Math.round(p.getWidth()))
}

test('home, search, keyboard, preferences, history, navigation and offline notices', async ({
  page,
}) => {
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('textbox')).toBeFocused()
  await page.keyboard.type('json')
  await expect(page.locator('article')).toHaveCount(1)
  await button(page, '收藏工具 JSON 格式化').click()
  await page.getByRole('textbox').press('Enter')
  await expect(page.locator('.tool-heading h1')).toHaveText('JSON 格式化')
  await page.locator('textarea').first().fill('pending')
  await page.locator('.search input').fill('qr')
  await page.locator('.search input').press('Escape')
  await expect(page.locator('textarea').first()).toHaveValue('pending')
  await button(page, '最近使用').click()
  await expect(page.locator('article')).toHaveCount(1)
  await button(page, '清空记录').click()
  await page.getByTitle('列表视图').click()
  await page.getByTitle('深色模式').click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(page, '我的收藏').click()
  await expect(page.locator('.list article')).toHaveCount(1)
  await page.getByTitle('Switch to English').click()
  await expect(page.locator('.view-heading')).toContainText('Favorites')
  await page.getByText('About LocalTool').click()
  const { buffer } = await download(page, 'Third-party notices')
  expect(buffer.toString()).toMatch(/react-dom .*MIT/)
  expect(buffer.toString()).toMatch(/pdf-lib /)
  await page.keyboard.press('Escape')
  await expect(page.locator('.dialog')).toBeHidden()
  const stored = await page.evaluate(() => JSON.stringify(localStorage))
  expect(stored).not.toContain('pending')
})

test('image compression, duplicate ZIP names, conversion and invalid input', async ({ page }) => {
  await open(page, 'compress')
  const sample = await png(page)
  await pick(page).setInputFiles([sample, sample])
  await button(page, '开始压缩').click()
  const zip = unzipSync((await download(page, '打包下载 ZIP')).buffer)
  expect(Object.keys(zip)).toEqual(['photo-compress.jpg', 'photo-compress-2.jpg'])
  expect([...zip['photo-compress.jpg'].slice(0, 3)]).toEqual([255, 216, 255])
  await page.getByLabel('输出格式').selectOption('webp')
  await expect(page.locator('.outputs')).toHaveCount(0)
  await open(page, 'convert')
  await pick(page).setInputFiles(sample)
  await button(page, '开始转换').click()
  const output = await download(page)
  expect((await inspectPng(page, output.buffer)).w).toBe(320)
  await button(page, '清空').click()
  await pick(page).setInputFiles({ ...sample, buffer: Buffer.from('bad data') })
  await button(page, '开始转换').click()
  await expect(page.getByRole('alert')).toContainText('无法读取图片')
})

test('target size auto-scales high-detail photos and respects the byte budget', async ({ page }) => {
  await open(page, 'compress')
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 1000
    const ctx = canvas.getContext('2d')!
    const pixels = ctx.createImageData(canvas.width, canvas.height)
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] = i % 251
      pixels.data[i + 1] = i % 157
      pixels.data[i + 2] = i % 227
      pixels.data[i + 3] = 255
    }
    ctx.putImageData(pixels, 0, 0)
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1]
  })
  const original = Buffer.from(base64, 'base64')
  expect(original.length).toBeGreaterThan(200 * 1024)
  await pick(page).setInputFiles({ name: 'detail.jpg', mimeType: 'image/jpeg', buffer: original })
  await page.getByText('限制文件大小').click()
  await page.getByRole('spinbutton').fill('0')
  await button(page, '开始压缩').click()
  await expect(page.getByRole('alert')).toBeVisible()
  for (const limit of [200, 50]) {
    await page.getByRole('spinbutton').fill(String(limit))
    await button(page, '开始压缩').click()
    const { buffer } = await download(page)
    expect(buffer.length).toBeLessThanOrEqual(limit * 1024)
    expect(buffer.length).toBeGreaterThan(limit * 512)
    expect([...buffer.slice(0, 3)]).toEqual([255, 216, 255])
  }
})

test('preset crop, marks on pixels, stitched order and dimensions', async ({ page }) => {
  await open(page, 'crop')
  const img = await png(page)
  await pick(page).setInputFiles(img)
  await expect(page.locator('.crop-stage img')).toBeVisible()
  await button(page, '1:1').click()
  await button(page, '裁剪图片').click()
  const square = await inspectPng(page, (await download(page)).buffer)
  expect(square.w).toEqual(square.h)
  expect(square.w).toBeGreaterThan(150)
  await open(page, 'watermark')
  await pick(page).setInputFiles(img)
  await page.getByLabel('水印文字').fill('LocalTool')
  await page.getByLabel('位置').selectOption('tile')
  await button(page, '添加水印').click()
  expect((await inspectPng(page, (await download(page)).buffer)).different).toBeGreaterThan(100)
  await open(page, 'stitch')
  const blue = await png(page, 'blue.png', 160, 90, '#0044ff')
  await pick(page).setInputFiles([img, blue])
  await page.getByTitle('下移').first().click()
  await button(page, '开始拼接').click()
  const joined = await inspectPng(page, (await download(page)).buffer)
  expect(joined).toMatchObject({ w: 320, h: 360, top: [0, 68, 255], end: [252, 66, 87] })
})

test('PDF merge order, ordered ranges, validation, individual ZIP and photo PDF', async ({ page }) => {
  const a = await pdf('a.pdf', [101, 102, 103])
  const b = await pdf('b.pdf', [201, 202])
  await open(page, 'merge')
  await pick(page).setInputFiles([a, b])
  await page.getByTitle('上移').last().click()
  await button(page, '合并 PDF').click()
  expect(await widths((await download(page)).buffer)).toEqual([201, 202, 101, 102, 103])
  await open(page, 'split')
  await pick(page).setInputFiles(a)
  await page.getByPlaceholder('1, 3-5, 2').fill('4')
  await button(page, '提取页面').click()
  await expect(page.getByRole('alert')).toContainText('页码无效')
  await page.getByPlaceholder('1, 3-5, 2').fill('3,1-2,2')
  await button(page, '提取页面').click()
  expect(await widths((await download(page)).buffer)).toEqual([103, 101, 102, 102])
  await page.getByText('每页拆成一个 PDF').click()
  await button(page, '逐页拆分').click()
  const zip = unzipSync((await download(page, '打包下载 ZIP')).buffer)
  expect(Object.keys(zip)).toEqual(['a-1.pdf', 'a-2.pdf', 'a-3.pdf'])
  expect(await widths(zip['a-3.pdf'])).toEqual([103])
  await open(page, 'image-pdf')
  await pick(page).setInputFiles([await png(page), await png(page, 'two.png', 180, 200)])
  await page.getByLabel('纸张大小').selectOption('fit')
  await button(page, '生成 PDF').click()
  expect(await widths((await download(page)).buffer)).toEqual([240, 135])
})

test('QR round trip with Unicode and passive URL display', async ({ page }) => {
  await open(page, 'qr')
  const text = 'https://example.org/中文?message=你好世界🌱'
  await page.getByLabel('二维码内容').fill(text)
  const result = await download(page, '下载 PNG')
  expect((await inspectPng(page, result.buffer)).w).toBe(512)
  await open(page, 'decode-qr')
  await pick(page).setInputFiles({ name: result.name, buffer: result.buffer, mimeType: 'image/png' })
  await expect(page.locator('textarea')).toHaveValue(text)
  await expect(page.locator('.workspace a')).toHaveCount(0)
  await pick(page).setInputFiles(await png(page))
  await expect(page.getByRole('alert')).toContainText('未找到二维码')
})
