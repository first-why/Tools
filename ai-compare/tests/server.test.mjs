import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { providers, validateRequest, streamAnswer } from '../providers.mjs'
import { startServer } from '../server.mjs'
import { readStream } from '../src/logic.ts'

const ask = { provider: 'openai', model: 'model-alpha', prompt: '什么是开源？', system: '简练' }
const bytes = new TextEncoder()
async function boot(t, options = {}) {
  const { server, url } = await startServer({
    request: async () => {
      throw Error('unexpected')
    },
    ...options,
  })
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const post = (path, data = {}, headers = {}) =>
    fetch(url + '/api/' + path, {
      method: 'POST',
      headers: {
        Origin: url,
        'x-ai-compare': 'desktop',
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(data),
    })
  return { post, url }
}
const response = (value = '好') =>
  Response.json({
    choices: [{ message: { content: value }, finish_reason: 'stop' }],
    usage: { total_tokens: 13 },
  })
const sse = (text) =>
  new Response(text, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } })
async function collect(r) {
  return Array.fromAsync(streamAnswer(r))
}
test('ZIP is self-contained, contains no private env or development files', () => {
  const zip = unzipSync(readFileSync('AI-Compare.zip'))
  assert.deepEqual(
    Object.keys(zip).sort(),
    [
      '启动 AI-Compare.cmd',
      '使用说明.txt',
      ...['AI-Compare.html', '.env.example', 'LICENSE', 'start.mjs', 'server.mjs', 'providers.mjs'].map(
        (s) => 'runtime/' + s,
      ),
    ].sort(),
  )
  assert.deepEqual(Buffer.from(zip['runtime/AI-Compare.html']), readFileSync('AI-Compare.html'))
})
test('only explicit provider IDs and configured endpoints can be selected', () => {
  assert.throws(() => providers({ CUSTOM_BASE_URL: 'http://example.com/v1' }))
  assert.throws(() => providers({ CUSTOM_BASE_URL: 'https://example.com/?token=1' }))
  const list = providers({ CUSTOM_BASE_URL: 'http://localhost:9000/v1/' })
  assert.equal(list.at(-1).url, 'http://localhost:9000/v1')
  for (const args of [
    { provider: 'other' },
    { model: '\n' },
    { prompt: ' ' },
    { prompt: 'a'.repeat(80001) },
    { system: 1 },
  ]) {
    assert.equal(validateRequest({ ...ask, ...args }, list), null)
  }
  assert.ok(validateRequest({ ...ask, model: 'repo/model:tag' }, list))
})
test('server enforces same origin, custom header and JSON, rejects unconfigured calls', async (t) => {
  const { post, url } = await boot(t)
  const page = await fetch(url)
  assert.equal(page.headers.get('x-frame-options'), 'DENY')
  await page.arrayBuffer()
  for (const headers of [
    { Origin: 'null' },
    { Origin: 'https://example.org' },
    { 'x-ai-compare': 'ignored' },
    { 'Content-Type': 'text/plain' },
  ]) {
    assert.equal((await post('settings', {}, headers)).status, 403)
  }
  assert.equal((await post('answer', ask)).status, 400)
  assert.equal((await post('key', { provider: 'ollama', key: 'wrong' })).status, 400)
  assert.equal((await post('answer', { prompt: 'x'.repeat(600001) })).status, 400)
  assert.equal((await post('unknown')).status, 404)
})
test('temporary key is per-provider, clearable, not in settings or generated messages', async (t) => {
  const calls = []
  const { post } = await boot(t, {
    env: { OPENAI_API_KEY: 'example-base-key', CUSTOM_BASE_URL: 'https://example.org/v1' },
    request: async (url, init) => {
      calls.push({
        url,
        key: init.headers.Authorization,
        body: JSON.parse(init.body),
        redirect: init.redirect,
      })
      return response()
    },
  })
  for (const key of ['example-temp-key', '']) {
    const settings = await (await post('key', { provider: 'openai', key })).text()
    assert.doesNotMatch(settings, /example-(temp|base)-key/)
    assert.equal(JSON.parse(settings).find((p) => p.id === 'openai').source, key ? 'temporary' : 'env')
    const output = []
    const result = await readStream(await post('answer', { ...ask, url: 'https://example.org' }), (s) =>
      output.push(s),
    )
    assert.equal(result.tokens, 13)
    assert.deepEqual(output, ['好'])
  }
  await (await post('answer', { ...ask, provider: 'custom' })).text()
  assert.equal(calls[0].url, 'https://api.openai.com/v1/chat/completions')
  assert.equal(calls[0].key, 'Bearer example-temp-key')
  assert.equal(calls[0].redirect, 'error')
  assert.deepEqual(calls[0].body, {
    messages: [
      { role: 'system', content: ask.system },
      { role: 'user', content: ask.prompt },
    ],
    model: ask.model,
    stream: true,
    store: false,
  })
  assert.equal(calls[1].key, 'Bearer example-base-key')
  assert.equal(calls[2].key, undefined)
  assert.equal(calls[2].url, 'https://example.org/v1/chat/completions')
})
test('SSE handles UTF-8 split across TCP chunks, comments, usage and final marker', async () => {
  const data = bytes.encode(
    ': ping\r\ndata: {"choices":[{"delta":{"content":"您好🧪"}}]}\r\n\r\ndata: {"choices":[{"finish_reason":"length"}],"usage":{"total_tokens":8}}\n\ndata: [DONE]\n\n',
  )
  const parts = await collect(
    sse(
      new ReadableStream({
        start(c) {
          for (const value of data) c.enqueue(Uint8Array.of(value))
          c.close()
        },
      }),
    ),
  )
  assert.equal(parts[0].text, '您好🧪')
  assert.equal(parts[1].tokens, 8)
  assert.equal(parts[1].finish, 'length')
  await assert.rejects(collect(sse('data: {"choices":[]}\n\n')), /incomplete/)
  await assert.rejects(collect(sse('data: {"error":{"message":"hidden"}}\n\n')), /provider/)
  await assert.rejects(
    readStream(new Response('{"text":"未完成"}\n'), () => {}),
    /中断/,
  )
})
test('upstream failures are sanitized, requests time out and truncated output is flagged', async (t) => {
  let step = 0
  const { post } = await boot(t, {
    env: { OPENAI_API_KEY: 'example-test' },
    timeout: 100,
    request: async (_, options) => {
      if (++step === 1) return new Response('do not echo example-test', { status: 429 })
      if (step === 2)
        return new Promise((_, reject) =>
          options.signal.addEventListener('abort', () => reject(Error('private'))),
        )
      return sse('data: {"choices":[{"delta":{"content":"前半段"},"finish_reason":"length"}]}\n\n')
    },
  })
  const first = await (await post('answer', ask)).text()
  assert.match(first, /429/)
  assert.doesNotMatch(first, /example-test/)
  assert.match(await (await post('answer', ask)).text(), /超时/)
  assert.equal((await readStream(await post('answer', ask), () => {})).truncated, true)
})
test(
  'client stops an active stream and the server aborts the corresponding upstream request',
  { timeout: 5000 },
  async (t) => {
    const { promise, resolve } = Promise.withResolvers()
    const { post } = await boot(t, {
      env: { OPENAI_API_KEY: 'example' },
      request: async (_, options) =>
        sse(
          new ReadableStream({
            start(c) {
              c.enqueue(bytes.encode('data: {"choices":[{"delta":{"content":"首段"}}]}\n\n'))
              options.signal.addEventListener('abort', () => {
                resolve()
                c.close()
              })
            },
          }),
        ),
    })
    const r = await post('answer', ask)
    const reader = r.body.getReader()
    assert.match(new TextDecoder().decode((await reader.read()).value), /首段/)
    await reader.cancel()
    await promise
  },
)
