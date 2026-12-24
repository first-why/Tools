import { test as base, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { startServer } from '../server.mjs'

type Options = { env?: Record<string, string>; request?: typeof fetch }
const test = base.extend<{ boot: (o?: Options) => Promise<void> }>({
  boot: async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    let api: Awaited<ReturnType<typeof startServer>> | undefined
    await use(async (options = {}) => {
      api = await startServer({
        request: async () => {
          throw Error('Unexpected request')
        },
        ...options,
      })
      await page.goto(api.url)
      await expect(page.locator('article')).toHaveCount(3)
    })
    api?.server.close()
    api?.server.closeAllConnections()
    expect(errors).toEqual([])
  },
})
const env = {
  OPENAI_API_KEY: 'fake-local-openai',
  DEEPSEEK_API_KEY: 'fake-local-deepseek',
  DASHSCOPE_API_KEY: 'fake-local-qwen',
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function download(page: Page) {
  const file = page.waitForEvent('download')
  await button(page, '导出').click()
  return readFile(await (await file).path(), 'utf8')
}
const answer = (text: string) =>
  new Response(
    'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n',
    { headers: { 'content-type': 'text/event-stream' } },
  )
test('sample works without contacting any model, including on a narrow screen', async ({
  page,
  boot,
}) => {
  let count = 0
  await page.setViewportSize({ width: 375, height: 810 })
  await boot({
    request: async () => {
      count++
      return answer('ignored')
    },
  })
  await button(page, '查看示例').click()
  await expect(page.getByText(/预先编写/)).toBeVisible()
  await expect(page.locator('article')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  expect(await download(page)).toContain('未调用模型')
  const savedQuestion = await page.getByLabel('输入问题').inputValue()
  await button(page, '复用问题').click()
  await expect(page.getByLabel('输入问题')).toHaveValue(savedQuestion)
  await button(page, '查看示例').click()
  await button(page, '返回工作台').click()
  await page.getByTitle('切换主题').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(count).toBe(0)
})
test('concurrent requests, safe Markdown, per-column failure and retry, winner, export and storage', async ({
  page,
  boot,
}) => {
  const sent: string[] = []
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await boot({
    env,
    request: async (url, init) => {
      const body = JSON.parse(String(init?.body))
      sent.push(body.messages[1].content)
      const first = sent.length <= 3
      if (sent.length === 3) release()
      await gate
      if (String(url).includes('openai.com') && first)
        return new Response('private details', { status: 429 })
      return answer(
        '**开源** ' + body.model + ' <iframe src="about:blank"></iframe> ![X](https://example.org/x)',
      )
    },
  })
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'PromptBox.txt', mimeType: 'text/plain', buffer: Buffer.from('写一段介绍') })
  await expect(page.getByLabel('输入问题')).toHaveValue('写一段介绍')
  await button(page, '系统提示词').click()
  await page.getByLabel('系统提示词').fill('中文写作')
  await button(page, '开始对比').click()
  expect(sent).toHaveLength(0)
  await button(page, '确认并发送').click()
  const cards = page.locator('article')
  await expect(cards.nth(1)).toContainText('429')
  await expect(cards.first().locator('.prose strong')).toHaveText('开源')
  await expect(cards.locator('img,iframe')).toHaveCount(0)
  expect(sent).toEqual(Array(3).fill('写一段介绍'))
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /写一段介绍|中文写作|fake-local/,
  )
  await cards.nth(1).getByTitle('重新请求此模型').click()
  await expect(page.getByRole('dialog')).toContainText('1 个模型')
  await button(page, '确认并发送').click()
  await expect(cards.nth(1)).toContainText('完成')
  expect(sent).toHaveLength(4)
  await cards.nth(1).getByTitle('标记优选').click()
  await button(page, '保存对比').click()
  await page.getByLabel('输入问题').fill('另一条问题')
  const md = await download(page)
  expect(md).toContain('写一段介绍')
  expect(md).toContain('已标记优选')
  expect(md).not.toMatch(/fake-local|另一条问题|private details/)
  await page.reload()
  await button(page, '已保存 1').click()
  await page.getByRole('dialog').getByText('写一段介绍').click()
  await expect(page.getByLabel('输入问题')).toHaveValue('写一段介绍')
  await button(page, '已保存 1').click()
  page.once('dialog', (d) => d.accept())
  await page.getByTitle('删除记录').click()
  await expect(page.getByRole('dialog')).toContainText('暂无保存记录')
})
test('configure, clear temporary key and choose two local Ollama models', async ({ page, boot }) => {
  const sent: string[] = []
  await boot({
    request: async (url, init) => {
      sent.push(String(url) + ' ' + JSON.parse(String(init?.body)).model)
      return answer('本地模型测试回答')
    },
  })
  await button(page, '配置 DeepSeek').click()
  await page.getByLabel('临时 API 密钥').fill('fake-ephemeral')
  await button(page, '设置临时密钥').click()
  await expect(page.getByRole('status')).toContainText('已设置')
  await expect(page.getByLabel('临时 API 密钥')).toHaveValue('')
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('fake-ephemeral')
  await button(page, '清除临时密钥').click()
  await expect(page.getByRole('status')).toContainText('已移除')
  await page.getByTitle('关闭', { exact: true }).click()
  await page.getByTitle('移除 通义千问').click()
  for (const i of [0, 1]) {
    await page.locator('article').nth(i).getByTitle('更换服务商或模型 ID').click()
    await page.getByRole('combobox').selectOption('ollama')
    await page.getByLabel('模型 ID').fill('local-model:' + (i + 1))
    await button(page, '确认切换').click()
  }
  await button(page, '写作创意').click()
  await button(page, '开始对比').click()
  await button(page, '确认并发送').click()
  await expect(page.getByText('本地模型测试回答')).toHaveCount(2)
  expect(sent.sort()).toEqual(
    [1, 2].map((i) => 'http://127.0.0.1:11434/v1/chat/completions local-model:' + i),
  )
})
test('stop one column, keep its partial response and let the rest finish', async ({ page, boot }) => {
  await boot({
    env,
    request: async (url, init) => {
      if (!String(url).includes('deepseek.com')) return answer('完成回答')
      return new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(
              new TextEncoder().encode('data: {"choices":[{"delta":{"content":"部分内容"}}]}\n\n'),
            )
            init?.signal?.addEventListener('abort', () => c.close())
          },
        }),
      )
    },
  })
  await button(page, '方案对比').click()
  await page.getByLabel('输入问题').press('Control+Enter')
  await button(page, '确认并发送').click()
  await expect(page.getByText('部分内容')).toBeVisible()
  await button(page, '停止').click()
  await expect(page.getByText(/已停止/)).toBeVisible()
  await expect(page.getByText('完成回答')).toHaveCount(2)
  await expect(page.getByText('部分内容')).toBeVisible()
})
