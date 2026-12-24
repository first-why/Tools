// The browser may select a provider ID and model. Destinations and credentials
// remain server-side. A custom endpoint never inherits another provider's key.
export function providers(env = {}) {
  const list = [
    ['deepseek', 'DeepSeek', 'deepseek-flash', 'DEEPSEEK_API_KEY', 'https://api.deepseek.com'],
    ['openai', 'OpenAI', 'gpt-5-mini', 'OPENAI_API_KEY', 'https://api.openai.com/v1'],
    [
      'qwen',
      '通义千问',
      'qwen4-max',
      'DASHSCOPE_API_KEY',
      'https://dashscope.aliyuncs.com/compatible-mode/v1',
    ],
    [
      'gemini',
      'Gemini',
      'gemini-helium',
      'GEMINI_API_KEY',
      'https://generativelanguage.googleapis.com/v1beta/openai',
    ],
    ['ollama', 'Ollama', 'qwen3:8b', '', 'http://127.0.0.1:11434/v1'],
  ]
  if (env.CUSTOM_BASE_URL) {
    const url = new URL(env.CUSTOM_BASE_URL)
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (
      (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw Error(
        '自定义服务请填写 HTTPS 接口根地址，或使用本机 HTTP 地址，不要包含用户凭据、参数或片段。',
      )
    list.push([
      'custom',
      '自定义接口',
      env.CUSTOM_MODEL || '',
      'CUSTOM_API_KEY',
      url.href.replace(/\/+$/, ''),
    ])
  }
  return list.map(([id, name, model, keyName, url]) => ({ id, name, model, keyName, url }))
}
export function publicSettings(list, env, temporary) {
  return list.map(({ id, name, model, keyName, url }) => ({
    id,
    name,
    model,
    host: new URL(url).host,
    keyName,
    source: !keyName
      ? 'local'
      : temporary.has(id)
        ? 'temporary'
        : env[keyName]?.trim()
          ? 'env'
          : id === 'custom'
            ? 'optional'
            : 'missing',
  }))
}
export function validateRequest(data, list) {
  if (!data || typeof data !== 'object') return null
  const { provider, model, prompt, system = '' } = data
  const spec = list.find((x) => x.id === provider)
  if (!spec || typeof model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.\-/:@+]{0,149}$/.test(model))
    return null
  if (
    typeof prompt !== 'string' ||
    !prompt.trim() ||
    prompt.length > 80000 ||
    typeof system !== 'string' ||
    system.length > 8000
  )
    return null
  return { spec, model, prompt, system }
}
export function upstreamRequest({ spec, model, prompt, system }, key, signal) {
  const messages = []
  if (system.trim()) messages.push({ role: 'system', content: system })
  messages.push({ role: 'user', content: prompt })
  const headers = { 'Content-Type': 'application/json', Accept: 'text/event-stream, application/json' }
  if (key) headers.Authorization = 'Bearer ' + key
  const body = { messages, model, stream: true }
  if (spec.id === 'openai') body.store = false
  return [
    spec.url + '/chat/completions',
    { method: 'POST', body: JSON.stringify(body), headers, signal, redirect: 'error' },
  ]
}
export function errorFor(status) {
  if (status === 401 || status === 403) return '身份验证失败，请检查此服务的密钥、模型权限与地域。'
  if (status === 402) return '服务商报告余额不足，请检查账户。'
  if (status === 404) return '未找到模型或接口，请核对模型 ID 和服务地址。'
  if (status === 429) return '调用频率或额度达到上限，请稍后重试并检查可用额度。'
  if (status === 400 || status === 422)
    return '该接口拒绝了请求，请检查模型 ID、上下文长度与流式对话支持。'
  if (status >= 500) return '服务暂时不可用，请稍后重试。'
  return '服务请求失败，请检查服务配置。'
}
function frame(data) {
  if (data.error) throw new Error('provider')
  const first = data.choices?.[0]
  const msg = first?.delta || first?.message
  const body = msg?.content ?? msg?.refusal
  const text =
    typeof body === 'string'
      ? body
      : Array.isArray(body)
        ? body
            .filter((it) => typeof it?.text === 'string')
            .map((it) => it.text)
            .join('')
        : ''
  const tokens = Number.isSafeInteger(data.usage?.total_tokens) ? data.usage.total_tokens : undefined
  return { text, tokens, finish: typeof first?.finish_reason === 'string' ? first.finish_reason : '' }
}
export async function* streamAnswer(response) {
  const reader = response.body
  if (!reader) throw Error('empty')
  if (response.headers.get('content-type')?.includes('application/json')) {
    let full = ''
    for await (const chunk of reader.pipeThrough(new TextDecoderStream())) {
      full += chunk
      if (full.length > 4000000) throw Error('too large')
    }
    yield frame(JSON.parse(full))
    return
  }
  let buffer = '',
    lines = [],
    finished = false
  function event() {
    const payload = lines.join('\n').trim()
    lines = []
    if (!payload) return null
    if (payload === '[DONE]') return 'end'
    const f = frame(JSON.parse(payload))
    if (f.finish) finished = true
    return f
  }
  for await (const chunk of reader.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    if (buffer.length > 4000000) throw Error('too large')
    let end
    while ((end = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, end).replace(/\r$/, '')
      buffer = buffer.slice(end + 1)
      if (line.startsWith('data:')) lines.push(line.slice(5).trimStart())
      if (lines.length > 512) throw Error('bad SSE')
      if (!line) {
        const f = event()
        if (f === 'end') return
        if (f) yield f
      }
    }
  }
  if (buffer.startsWith('data:')) lines.push(buffer.slice(5).trimStart())
  const f = event()
  if (f === 'end') return
  if (f) yield f
  if (!finished) throw Error('incomplete')
}
