export type Source = 'missing' | 'temporary' | 'env' | 'local' | 'optional'
export type Provider = {
  id: string
  name: string
  host: string
  source: Source
  keyName: string
  model: string
}
export type Model = { id: string; provider: string; model: string }
export type Question = { prompt: string; system: string }
export type State = 'waiting' | 'busy' | 'done' | 'cancelled' | 'failed'
export type Answer = Model & {
  text: string
  state: State
  elapsed: number
  error?: string
  tokens?: number
  truncated?: boolean
}
export type Comparison = Question & { time: number; answers: Answer[]; best: string }
export function model(spec: Provider, index = 0): Answer {
  return {
    id: index + '-' + Math.random().toString(36).slice(2),
    provider: spec.id,
    model: spec.model,
    state: 'waiting',
    text: '',
    elapsed: 0,
  }
}
export const label: Record<string, string> = {
  deepseek: 'DeepSeek',
  openai: 'OpenAI',
  qwen: '通义千问',
  gemini: 'Gemini',
  ollama: 'Ollama',
  custom: '自定义接口',
  sample1: '示例 A',
  sample2: '示例 B',
  sample3: '示例 C',
}
export const choices = [
  [
    '写作创意',
    '为一款能离线使用的免费工具箱写三个公众号标题。每个标题不超过 26 个字，分别突出使用场景、开发故事和隐私。',
  ],
  ['代码审查', '请帮我审查以下代码，说明潜在问题、最小修改方案与回归测试。\n\n'],
  [
    '方案对比',
    '我想做一个个人读书笔记工具。请从维护成本、隐私、搜索效率三个角度对比本地文件和云数据库两种方案，用表格呈现。',
  ],
]
export const example: Comparison = {
  time: 0,
  best: '',
  system: '',
  prompt:
    '给一个免费开源的离线工具箱写一段公众号开场白。读者是经常处理图片和 PDF 的上班族，语气自然，控制在 100 字以内。',
  answers: [
    [
      '故事切入',
      '今天发推文的时候，我做了件挺有意思的事。给新做的工具箱截了张图，嫌文件太大，又把截图拖回了工具箱。**我写的第一个工具，先帮我自己省了一道工序。**',
    ],
    [
      '日常场景',
      '报名照不能超过 200 KB，申请表得排在附件前面，手头的合同又不方便上传。\n\n**这三件事，现在打开一个文件就能办。** 我把常用的 20 个功能装进了一个离线工具箱。',
    ],
    [
      '直接介绍',
      '分享一个我自己做的开源工具箱，叫 **LocalTool**。解压，双击，用浏览器打开。\n\n压图片、拼长图、合并 PDF 都能在电脑上完成。试着断开 Wi-Fi，你会发现每个按钮照样能用。',
    ],
  ].map(([name, text], i) => ({
    id: 'sample' + (i + 1),
    provider: 'sample' + (i + 1),
    model: name,
    text,
    elapsed: 0,
    state: 'done',
  })),
}
export function exportMarkdown(item: Comparison, demo = false) {
  return (
    [
      '# ' + (demo ? '示例对比（预先编写，未调用模型）' : '模型回答对比'),
      '## 问题\n\n' + item.prompt,
      item.system ? '## 系统提示词\n\n' + item.system : '',
      ...item.answers.map((a) =>
        [
          '## ' + label[a.provider] + ' · ' + a.model + (item.best === a.id ? '（已标记优选）' : ''),
          [
            a.elapsed ? (a.elapsed / 1000).toFixed(2) + ' 秒' : '',
            a.tokens !== undefined ? a.tokens + ' tokens' : '',
            a.state === 'cancelled' ? '已停止' : a.truncated ? '回答可能被截断' : '',
            a.error || '',
          ]
            .filter(Boolean)
            .join(' · '),
          a.text || '（无回答）',
        ]
          .filter(Boolean)
          .join('\n\n'),
      ),
    ]
      .filter(Boolean)
      .join('\n\n') + '\n'
  )
}
export async function post(path: string, data: unknown, signal?: AbortSignal) {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-AI-Compare': 'desktop' },
    body: JSON.stringify(data),
    signal,
  })
  if (!response.ok) {
    const note = await response.json().catch(() => ({}))
    throw Error(note?.error || '本机服务请求失败。')
  }
  return response
}
export async function readStream(response: Response, append: (s: string) => void) {
  if (!response.body) throw Error('没有收到数据。')
  let buffer = ''
  let final: { tokens?: number; truncated?: boolean } | undefined
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const line of lines) {
      if (!line.trim()) continue
      const frame = JSON.parse(line)
      if (frame.error) throw Error(frame.error)
      if (frame.text) append(frame.text)
      if (frame.done) final = frame
    }
  }
  if (!final) throw Error('回答中断，已保留收到的文本。')
  return final
}
export function readSaved(): Comparison[] {
  try {
    const records = JSON.parse(localStorage.getItem('compare:saved') || '[]')
    return Array.isArray(records)
      ? records.filter(
          (item) =>
            item &&
            typeof item.prompt === 'string' &&
            item.prompt.length <= 80000 &&
            typeof item.system === 'string' &&
            item.system.length <= 8000 &&
            typeof item.best === 'string' &&
            Number.isSafeInteger(item.time) &&
            Array.isArray(item.answers) &&
            item.answers.length >= 2 &&
            item.answers.length <= 4 &&
            item.answers.every(
              (a: Answer) =>
                a &&
                typeof a.text === 'string' &&
                typeof a.model === 'string' &&
                typeof a.id === 'string' &&
                typeof a.provider === 'string' &&
                Object.hasOwn(label, a.provider) &&
                ['waiting', 'done', 'cancelled', 'failed'].includes(a.state) &&
                Number.isFinite(a.elapsed) &&
                (a.tokens === undefined || Number.isSafeInteger(a.tokens)) &&
                (a.error === undefined || typeof a.error === 'string'),
            ),
        )
      : []
  } catch {
    return []
  }
}
