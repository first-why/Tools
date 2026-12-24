import http from 'node:http'
import { readFileSync } from 'node:fs'
import {
  providers,
  publicSettings,
  validateRequest,
  upstreamRequest,
  errorFor,
  streamAnswer,
} from './providers.mjs'
const html = () => readFileSync(new URL('./AI-Compare.html', import.meta.url))
const security = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
}
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...security })
  res.end(JSON.stringify(data))
}
async function readRequest(req) {
  const parts = []
  let length = 0
  for await (const part of req) {
    length += part.length
    if (length > 600000) throw new Error('too large')
    parts.push(part)
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'))
}

export async function startServer({
  port = 0,
  env = {},
  request = fetch,
  timeout = 180000,
  document = html(),
} = {}) {
  const list = providers(env)
  const temporary = new Map()
  let running = 0
  const server = http.createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (req, res) => {
      const host = '127.0.0.1:' + server.address().port
      const failure = (code, msg) => json(res, code, { error: msg })
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
        return failure(403, '仅限本机工作台访问')
      if (req.method === 'GET' && req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...security })
        res.end(document)
        return
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['x-ai-compare'] !== 'desktop' ||
        req.headers['content-type']?.split(';')[0] !== 'application/json'
      )
        return failure(403, '请使用本机工作台')
      let data
      try {
        data = await readRequest(req)
      } catch {
        return failure(400, '请求格式或大小不正确')
      }
      if (req.url === '/api/settings') return json(res, 200, publicSettings(list, env, temporary))
      if (req.url === '/api/key') {
        const spec = list.find((s) => s.id === data?.provider && s.keyName)
        if (!spec || typeof data.key !== 'string' || !/^[\x21-\x7e]{0,2048}$/.test(data.key))
          return failure(400, '请检查密钥格式')
        if (data.key) temporary.set(spec.id, data.key)
        else temporary.delete(spec.id)
        return json(res, 200, publicSettings(list, env, temporary))
      }
      if (req.url !== '/api/answer') return failure(404, '未知操作')
      if (running >= 8) return failure(429, '请等待上一次请求结束')
      const input = validateRequest(data, list)
      if (!input) return failure(400, '请检查模型 ID、问题及系统提示词长度')
      const spec = input.spec
      const key = spec.keyName ? temporary.get(spec.id) || env[spec.keyName]?.trim() || '' : ''
      if (!key && spec.keyName && spec.id !== 'custom')
        return failure(400, '请先在「模型设置」中配置此服务的 API 密钥')
      const controller = new AbortController()
      let expired = false
      const timer = setTimeout(() => {
        expired = true
        controller.abort()
      }, timeout)
      res.once('close', () => {
        if (!res.writableEnded) controller.abort()
      })
      running++
      const send = (event) => {
        if (!res.destroyed) res.write(JSON.stringify(event) + '\n')
      }
      try {
        const response = await request(...upstreamRequest(input, key, controller.signal))
        if (!response.ok) {
          await response.body?.cancel().catch(() => {})
          return failure(502, 'HTTP ' + response.status + ' · ' + errorFor(response.status))
        }
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...security })
        res.flushHeaders()
        let size = 0,
          tokens,
          finish = ''
        for await (const item of streamAnswer(response)) {
          if (controller.signal.aborted) throw new Error('cancelled')
          if (item.text) {
            size += item.text.length
            if (size > 1000000) throw new Error('too large')
            send({ text: item.text })
          }
          if (item.tokens !== undefined) tokens = item.tokens
          if (item.finish) finish = item.finish
        }
        if (!size) send({ error: '未收到可展示的文本，请检查模型或服务商设置。' })
        else send({ done: true, tokens, truncated: finish === 'length' || finish === 'content_filter' })
        res.end()
      } catch {
        // Provider errors can echo secrets or private prompts. Never forward raw errors.
        if (res.destroyed || res.writableEnded) return
        const note = expired
          ? '等待超时，请稍后重试。'
          : spec.id === 'ollama'
            ? '请检查 Ollama 是否已启动、模型是否已下载。'
            : '连接失败或回答中断，请检查网络与模型的对话接口。'
        if (!res.headersSent) return failure(502, note)
        send({ error: note })
        res.end()
      } finally {
        running--
        clearTimeout(timer)
        controller.abort()
      }
    },
  )
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
  return { server, url: 'http://127.0.0.1:' + server.address().port }
}
