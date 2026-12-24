import { useState, useRef, useEffect, useMemo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import MarkdownIt from 'markdown-it'
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  CodeXml,
  Columns3,
  Copy,
  Download,
  FileUp,
  KeyRound,
  Layers,
  Lightbulb,
  LoaderCircle,
  MessageSquare,
  Moon,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  Square,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import {
  choices,
  example,
  exportMarkdown,
  label,
  model,
  post,
  readSaved,
  readStream,
  type Provider,
  type Answer,
  type Comparison,
  type Question,
} from './logic'
import './app.css'
const md = new MarkdownIt({ html: false, linkify: false, breaks: true })
md.renderer.rules.image = (tokens, i) => md.utils.escapeHtml('[图片 ' + tokens[i].content + ']')
md.renderer.rules.link_open = () => '<span>'
md.renderer.rules.link_close = () => '</span>'
const stateLabel = {
  waiting: '待提问',
  done: '完成',
  failed: '请求失败',
  cancelled: '已停止',
  busy: '正在生成',
}
const initials: Record<string, string> = {
  deepseek: 'D',
  openai: 'O',
  qwen: 'Q',
  gemini: 'G',
  ollama: 'L',
  custom: 'C',
  sample1: 'A',
  sample2: 'B',
  sample3: 'C',
}
const sourceName = {
  missing: '待配置',
  local: '本机接口',
  env: '环境变量',
  temporary: '临时密钥',
  optional: '可选密钥',
}
function saveText(name: string, body: string) {
  const a = document.createElement('a')
  const src = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }))
  a.href = src
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(src), 15000)
}
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
function Badge({ id }: { id: string }) {
  return (
    <span aria-hidden="true" className={'badge ' + id}>
      {initials[id]}
    </span>
  )
}
function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="modal-header between">
        <h2>{title}</h2>
        <button className="icon" title="关闭" onClick={close}>
          <X />
        </button>
      </div>
      <div className="modal-body stack">{children}</div>
    </dialog>
  )
}
function Settings({
  specs,
  active,
  setSpecs,
  update,
}: {
  specs: Provider[]
  active: string
  setSpecs: (s: Provider[]) => void
  update: (s: string) => void
}) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const spec = specs.find((s) => s.id === active) || specs[0]
  async function set(value: string) {
    setBusy(true)
    setMessage('')
    try {
      const result = await post('key', { provider: spec.id, key: value.trim() })
      setSpecs(await result.json())
      setKey('')
      setMessage(value ? '临时密钥已设置，调用时由服务商验证。' : '临时密钥已移除。')
    } catch {
      setMessage('设置失败，请检查密钥格式或重启本机服务。')
    } finally {
      setBusy(false)
    }
  }
  if (!spec) return <p>请从启动器打开本机工作台。</p>
  return (
    <>
      <p className="hint">
        密钥由本机服务使用。手动输入的密钥只保留到服务关闭，也可通过 <code>.env</code>{' '}
        配置。密钥不会随对比记录导出。
      </p>
      <div className="provider-list">
        {specs.map((s) => (
          <button
            key={s.id}
            disabled={busy}
            className={spec === s ? 'chosen' : ''}
            onClick={() => {
              setKey('')
              setMessage('')
              update(s.id)
            }}
          >
            <Badge id={s.id} />
            <span>
              {s.name}
              <small>{sourceName[s.source]}</small>
            </span>
            {spec === s && <Check />}
          </button>
        ))}
      </div>
      <div className="stack credentials">
        <div className="between">
          <strong>{spec.name}</strong>
          <small>{spec.host}</small>
        </div>
        {spec.keyName ? (
          <>
            <label>
              临时 API 密钥
              <input
                type="password"
                autoComplete="off"
                value={key}
                placeholder="粘贴此服务商的密钥"
                disabled={busy}
                onChange={(e) => setKey(e.target.value)}
              />
            </label>
            <small>
              环境变量名为 <code>{spec.keyName}</code>。
              {spec.id === 'qwen' ? '默认接入阿里云百炼北京地域。' : ''}请确认上方服务域名后再设置。
            </small>
            <div className="row">
              <button className="btn primary" onClick={() => set(key)} disabled={!key.trim() || busy}>
                设置临时密钥
              </button>
              {spec.source === 'temporary' && (
                <button disabled={busy} className="btn" onClick={() => set('')}>
                  清除临时密钥
                </button>
              )}
            </div>
          </>
        ) : (
          <p>
            请先在电脑上运行 Ollama，下载本地模型。在回答卡片中填写 <code>ollama list</code>{' '}
            显示的模型名。本工具不会自动下载模型。
          </p>
        )}
        {message && (
          <div className="note" role="status">
            {message}
          </div>
        )}
      </div>
      <small>
        需要自定义兼容服务时，在启动目录的 .env 填写 CUSTOM_BASE_URL 后重启。模型 ID
        可在各回答卡片中修改。
      </small>
      <button
        className="link"
        onClick={() =>
          saveText(
            'AI-Compare-licenses.txt',
            (document.getElementById('licenses') as HTMLTemplateElement).content.textContent || '',
          )
        }
      >
        AI-Compare 1.0 · MIT 与第三方许可
      </button>
    </>
  )
}
function ModelPicker({
  current,
  specs,
  apply,
  close,
}: {
  current?: Answer
  specs: Provider[]
  apply: (a: Answer) => void
  close: () => void
}) {
  const [spec, select] = useState(specs.find((s) => s.id === current?.provider) || specs[0])
  const [id, setId] = useState(current?.model || spec?.model || '')
  if (!spec) return <p>未连接到本机服务。</p>
  return (
    <>
      <label>
        服务商
        <select
          value={spec.id}
          onChange={(e) => {
            const s = specs.find((p) => p.id === e.target.value)!
            select(s)
            setId(s.model)
          }}
        >
          {specs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {sourceName[p.source]}
            </option>
          ))}
        </select>
      </label>
      <label>
        模型 ID
        <input
          value={id}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setId(e.target.value)}
          placeholder={spec.id === 'ollama' ? '填写已下载的模型名' : '填写服务商提供的模型 ID'}
        />
      </label>
      <small>
        请求将发送至 {spec.host}。示例 ID
        仅供起步，具体可用模型取决于你的账号和地区。切换模型会清空此栏的旧回答。
      </small>
      <div className="row end">
        <button className="btn" onClick={close}>
          取消
        </button>
        <button
          className="btn primary"
          disabled={!/^[a-zA-Z0-9][a-zA-Z0-9_.:/@+-]{0,149}$/.test(id.trim())}
          onClick={() => apply({ ...model(spec), model: id.trim() })}
        >
          {current ? '确认切换' : '添加模型'}
        </button>
      </div>
    </>
  )
}
function Body({ answer }: { answer: Answer }) {
  const html = useMemo(
    () => (answer.state !== 'busy' && answer.text.length <= 180000 ? md.render(answer.text) : ''),
    [answer.text, answer.state],
  )
  if (!html) return <div className="prose plain">{answer.text}</div>
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
}
type Popup =
  | { type: 'settings'; id: string }
  | { type: 'model'; current?: Answer }
  | { type: 'saved' }
  | { type: 'confirm'; single?: Answer }
const empty: Question = { prompt: '', system: '' }
function App() {
  const [specs, setSpecs] = useState<Provider[]>([])
  const [disconnected, setDisconnected] = useState(false)
  const [draft, setDraft] = useState<Question>(empty)
  const [showSystem, setShowSystem] = useState(false)
  const [entries, setEntries] = useState<Answer[]>([])
  const [sent, setSent] = useState<Question>()
  const [winner, setWinner] = useState('')
  const [view, setView] = useState<Comparison>()
  const [popup, setPopup] = useState<Popup>()
  const [saved, setSaved] = useState(readSaved)
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('compare:theme') === 'dark'
    } catch {
      return false
    }
  })
  const [toast, setToast] = useState('')
  const timeout = useRef(0)
  const queue = useRef(new Map<string, AbortController>())
  const input = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const busy = entries.some((a) => a.state === 'busy')
  const show = view ? view.answers : entries
  const demo = view === example
  const visible = view || draft
  const best = view ? view.best : winner
  const changed = !!sent && (sent.prompt !== draft.prompt || sent.system !== draft.system)
  const snapshot = (): Comparison =>
    view || { ...(sent || draft), answers: entries, time: Date.now(), best: winner }
  const hasResults = show.some((a) => a.text)
  function notify(value: string) {
    setToast(value)
    window.clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => setToast(''), 3200)
  }
  function settings(id = '') {
    setPopup({ type: 'settings', id })
  }
  const close = () => setPopup(undefined)
  useEffect(() => {
    if (location.protocol === 'file:') {
      setDisconnected(true)
      return
    }
    post('settings', {})
      .then((r) => r.json())
      .then((list: Provider[]) => {
        setSpecs(list)
        let previous: Answer[] = []
        try {
          const raw = JSON.parse(localStorage.getItem('compare:models') || '[]')
          if (Array.isArray(raw))
            previous = raw.flatMap((item) => {
              const p = list.find((s) => s.id === item?.provider)
              return p && typeof item.model === 'string' ? [{ ...model(p), model: item.model }] : []
            })
        } catch {}
        setEntries(
          previous.length >= 2 && previous.length <= 4 ? previous : list.slice(0, 3).map(model),
        )
      })
      .catch(() => setDisconnected(true))
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    try {
      localStorage.setItem('compare:theme', document.documentElement.dataset.theme)
    } catch {}
  }, [dark])
  useEffect(() => {
    if (entries.length >= 2)
      try {
        const models = JSON.stringify(entries.map((a) => ({ provider: a.provider, model: a.model })))
        if (models !== localStorage.getItem('compare:models'))
          localStorage.setItem('compare:models', models)
      } catch {}
  }, [entries])
  function spec(a: Answer) {
    return specs.find((s) => s.id === a.provider)
  }
  function update(id: string, fn: (a: Answer) => Answer) {
    setEntries((old) => old.map((a) => (a.id === id ? fn(a) : a)))
  }
  function cancel(id: string) {
    const controller = queue.current.get(id)
    if (!controller) return
    controller.abort()
    queue.current.delete(id)
    update(id, (a) => ({ ...a, state: 'cancelled' }))
  }
  function cancelAll() {
    for (const id of queue.current.keys()) cancel(id)
  }
  async function request(a: Answer, q: Question) {
    if (queue.current.has(a.id)) return
    const controller = new AbortController()
    queue.current.set(a.id, controller)
    const start = performance.now()
    const elapsed = () => Math.round(performance.now() - start)
    const live = () => queue.current.get(a.id) === controller
    update(a.id, (old) => ({
      ...old,
      state: 'busy',
      elapsed: 0,
      text: '',
      error: undefined,
      truncated: undefined,
      tokens: undefined,
    }))
    try {
      const response = await post(
        'answer',
        { provider: a.provider, model: a.model, ...q },
        controller.signal,
      )
      const result = await readStream(response, (chunk) => {
        if (live()) update(a.id, (old) => ({ ...old, text: old.text + chunk, elapsed: elapsed() }))
      })
      if (live())
        update(a.id, (old) => ({
          ...old,
          state: 'done',
          elapsed: elapsed(),
          tokens: result.tokens,
          truncated: result.truncated,
        }))
    } catch (err) {
      if (live())
        update(a.id, (old) => ({
          ...old,
          state: 'failed',
          error: (err as Error).message || '请求失败',
          elapsed: elapsed(),
        }))
    } finally {
      if (live()) queue.current.delete(a.id)
    }
  }
  function submit() {
    if (view || busy || !draft.prompt.trim() || !entries.length) return
    const missing = entries.find((a) => spec(a)?.source === 'missing')
    if (missing) {
      settings(missing.provider)
      return
    }
    if (new Set(entries.map((a) => a.provider + '|' + a.model)).size !== entries.length) {
      notify('对比中有相同的模型，请切换模型 ID 或移除重复栏。')
      return
    }
    setPopup({ type: 'confirm' })
  }
  function run() {
    close()
    if (popup?.type === 'confirm' && popup.single && sent) {
      if (winner === popup.single.id) setWinner('')
      void request(popup.single, sent)
      return
    }
    setSent(draft)
    setWinner('')
    for (const a of entries) void request(a, draft)
  }
  function retry(a: Answer) {
    if (!sent || changed) return
    if (spec(a)?.source === 'missing') {
      settings(a.provider)
      return
    }
    setPopup({ type: 'confirm', single: a })
  }
  function apply(item: Answer) {
    if (popup?.type !== 'model') return
    const previous = popup.current
    if (previous?.id === winner) setWinner('')
    setEntries((old) => (previous ? old.map((a) => (a.id === previous.id ? item : a)) : [...old, item]))
    close()
  }
  function persist(data: Comparison[]) {
    try {
      localStorage.setItem('compare:saved', JSON.stringify(data))
      setSaved(data)
      return true
    } catch {
      notify('浏览器存储空间不足，请用导出功能保留结果。')
      return false
    }
  }
  function save() {
    if (persist([snapshot(), ...readSaved()])) notify('对比已保存到本机浏览器。')
  }
  function insert(text: string) {
    setDraft({ ...draft, prompt: text })
    requestAnimationFrame(() => input.current?.focus())
  }
  const targets = popup?.type === 'confirm' && popup.single ? [popup.single] : entries
  const selectedInfo = targets
    .map((a) => label[a.provider] + ' · ' + a.model + ' (' + spec(a)?.host + ')')
    .join('、')
  return (
    <>
      <header>
        <div className="shell top">
          <div className="brand">
            <span className="logo">
              <Columns3 />
            </span>
            AI-Compare
          </div>
          <nav>
            <button className={!view ? 'active' : ''} onClick={() => setView(undefined)}>
              <Layers />
              对比工作台
            </button>
            <button
              onClick={() => {
                setSaved(readSaved())
                setPopup({ type: 'saved' })
              }}
            >
              <Bookmark />
              已保存{saved.length > 0 ? ' ' + saved.length : ''}
            </button>
          </nav>
          <div className="row right">
            <button className="icon" title="切换主题" onClick={() => setDark(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button className="btn" onClick={() => settings()} disabled={busy || disconnected}>
              <Settings2 />
              模型设置
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        <div className="between heading">
          <h1>{view ? (demo ? '示例对比' : '保存的对比') : '对比提问'}</h1>
          {view ? (
            <button className="btn" onClick={() => setView(undefined)}>
              <ArrowLeft />
              返回工作台
            </button>
          ) : (
            <button className="link" disabled={busy} onClick={() => setView(example)}>
              <Play />
              查看示例
            </button>
          )}
        </div>
        {disconnected && (
          <p className="notice">
            未连接本机服务。请解压下载包并运行「启动 AI-Compare.cmd」，或执行 node runtime/start.mjs
            --open。
          </p>
        )}
        {demo && (
          <p className="notice">
            以下是预先编写的示例文案，用于展示对比方式。没有调用模型，不代表实际模型表现。
          </p>
        )}
        <section className="composer">
          {(view ? view.system : showSystem) && (
            <textarea
              rows={2}
              className="system"
              value={visible.system}
              readOnly={!!view || busy}
              maxLength={8000}
              aria-label="系统提示词"
              placeholder="统一的系统提示词，例如「以产品经理的视角回答」"
              onChange={(e) => setDraft({ ...draft, system: e.target.value })}
            />
          )}
          <textarea
            ref={input}
            aria-label="输入问题"
            maxLength={80000}
            value={visible.prompt}
            readOnly={!!view || busy}
            spellCheck={false}
            autoComplete="off"
            rows={3}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
            onChange={(e) => setDraft({ ...draft, prompt: e.target.value })}
            placeholder="输入一个问题，让不同模型同时作答…"
          />
          {!view && (
            <div className="between composer-actions">
              <div className="row">
                <input
                  hidden
                  ref={file}
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (!f) return
                    try {
                      if (f.size > 320000) throw Error()
                      const text = new TextDecoder('utf-8', { fatal: true }).decode(
                        await f.arrayBuffer(),
                      )
                      if (!text.trim() || text.length > 80000) throw Error()
                      if (!draft.prompt || window.confirm('用导入的文件替换当前问题？')) insert(text)
                    } catch {
                      notify('请选择 8 万字符以内的 UTF-8 TXT 或 Markdown 文件。')
                    }
                  }}
                />
                <button
                  className="subtle"
                  disabled={busy}
                  onClick={() => file.current?.click()}
                  title="导入 PromptBox 的 TXT 或 Markdown 文稿"
                >
                  <FileUp />
                  导入文本
                </button>
                <button
                  className={'subtle ' + (showSystem || draft.system ? 'tint' : '')}
                  disabled={busy}
                  onClick={() => setShowSystem(!showSystem)}
                >
                  <Settings2 />
                  系统提示词{draft.system ? ' · 已填' : ''}
                </button>
                {draft.prompt && (
                  <button title="清空问题" disabled={busy} className="icon" onClick={() => insert('')}>
                    <X />
                  </button>
                )}
              </div>
              <div className="row send">
                <small>{draft.prompt.length ? draft.prompt.length + ' 字符' : 'Ctrl + Enter'}</small>
                {busy ? (
                  <button className="btn stop" onClick={cancelAll}>
                    <Square />
                    全部停止
                  </button>
                ) : (
                  <button
                    className="btn primary"
                    disabled={!draft.prompt.trim() || disconnected || !entries.length}
                    onClick={submit}
                  >
                    <ArrowUp />
                    开始对比
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
        {!view && !draft.prompt && !busy && (
          <div className="row quick">
            <small>试试这些问题</small>
            {choices.map(([tag, text], i) => {
              const I = [Lightbulb, CodeXml, Columns3][i]
              return (
                <button key={tag} onClick={() => insert(text)}>
                  <I />
                  {tag}
                </button>
              )
            })}
          </div>
        )}
        {!view && changed && (
          <p className="note">
            下方仍显示上次提问的结果。
            <button className="link" onClick={() => sent && setDraft(sent)}>
              恢复上次问题
            </button>
          </p>
        )}
        <div className="between heading results-title">
          <h2>
            回答对比 <span>{show.length}</span>
          </h2>
          <div className="row actions">
            {view && !disconnected && (
              <button
                className="btn"
                onClick={() => {
                  if (
                    (draft.prompt || draft.system) &&
                    (draft.prompt !== view.prompt || draft.system !== view.system) &&
                    !window.confirm('用这份问题和系统提示词替换当前草稿？不会自动发送。')
                  )
                    return
                  setDraft({ prompt: view.prompt, system: view.system })
                  setShowSystem(Boolean(view.system))
                  setView(undefined)
                  requestAnimationFrame(() => input.current?.focus())
                }}
              >
                <ArrowLeft />
                复用问题
              </button>
            )}
            {!view && hasResults && (
              <button className="btn" disabled={busy} onClick={save}>
                <Bookmark />
                保存对比
              </button>
            )}
            {hasResults && (
              <button
                className="btn"
                disabled={busy}
                onClick={() => saveText('AI-Compare.md', exportMarkdown(snapshot(), demo))}
              >
                <Download />
                导出
              </button>
            )}
            {!view && entries.length < 4 && (
              <button
                className="btn"
                disabled={busy || !specs.length}
                onClick={() => setPopup({ type: 'model' })}
              >
                <Plus />
                添加模型
              </button>
            )}
          </div>
        </div>
        <section className={'results n' + show.length}>
          {show.map((a) => {
            const p = spec(a),
              ready = p?.source !== 'missing'
            return (
              <article key={a.id} className={a.provider + (a.id === best ? ' favorite' : '')}>
                <div className="card-top between">
                  <button
                    className="row select-model"
                    disabled={busy || !!view}
                    onClick={() => setPopup({ type: 'model', current: a })}
                    title={view ? a.model : '更换服务商或模型 ID'}
                  >
                    <Badge id={a.provider} />
                    <span>
                      <strong>
                        {label[a.provider]}
                        {!view && <ChevronDown />}
                      </strong>
                      <small>{a.model}</small>
                    </span>
                  </button>
                  {!view && entries.length > 2 && !busy && (
                    <button
                      className="icon remove"
                      title={'移除 ' + label[a.provider]}
                      onClick={() => {
                        setEntries((old) => old.filter((x) => x.id !== a.id))
                        if (winner === a.id) setWinner('')
                      }}
                    >
                      <X />
                    </button>
                  )}
                </div>
                {a.state === 'waiting' ? (
                  <div className="blank">
                    <div className="ghost">
                      <MessageSquare />
                      <span />
                      <span />
                    </div>
                    <strong>
                      {!ready ? '尚未配置密钥' : sent ? '可以对比上一次问题' : '等待提问'}
                    </strong>
                    {!ready ? (
                      <button className="link" disabled={busy} onClick={() => settings(a.provider)}>
                        <KeyRound />
                        配置 {label[a.provider]}
                      </button>
                    ) : sent && !changed ? (
                      <button className="link" disabled={busy} onClick={() => retry(a)}>
                        单独发送上次问题
                      </button>
                    ) : (
                      <small>回答将显示在这里</small>
                    )}
                  </div>
                ) : (
                  <div className="answer">
                    {a.text && <Body answer={a} />}
                    {a.state === 'busy' && (
                      <div className="row generating">
                        <LoaderCircle />
                        {a.text ? '正在生成…' : '正在等待首段回答…'}
                      </div>
                    )}
                    {a.error && (
                      <p className="error">
                        <AlertCircle />
                        {a.error}
                      </p>
                    )}
                    {a.truncated && <small>回答可能因长度或内容限制被截断。</small>}
                  </div>
                )}
                {a.state !== 'waiting' && (
                  <div className="between answer-foot">
                    <small>
                      {demo ? '示例' : stateLabel[a.state]}
                      {a.elapsed > 0 && ' · ' + (a.elapsed / 1000).toFixed(1) + ' 秒'}
                      {a.tokens !== undefined && ' · ' + a.tokens + ' tokens'}
                    </small>
                    <div className="row">
                      {a.state === 'busy' ? (
                        <button className="link" onClick={() => cancel(a.id)}>
                          <Square />
                          停止
                        </button>
                      ) : (
                        <>
                          {!view && a.text && (
                            <button
                              className={'icon ' + (winner === a.id ? 'best' : '')}
                              aria-pressed={winner === a.id}
                              title="标记优选"
                              onClick={() => setWinner(winner === a.id ? '' : a.id)}
                            >
                              <Star fill={winner === a.id ? 'currentColor' : 'none'} />
                            </button>
                          )}
                          {!view && (
                            <button
                              className="icon"
                              title="重新请求此模型"
                              disabled={changed || !sent}
                              onClick={() => retry(a)}
                            >
                              <RefreshCw />
                            </button>
                          )}
                          {a.text && (
                            <button
                              className="icon"
                              title="复制回答"
                              onClick={async () =>
                                notify(
                                  (await copy(a.text))
                                    ? '回答已复制'
                                    : '浏览器未允许复制，请手动选取文字。',
                                )
                              }
                            >
                              <Copy />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </section>
        <p className="footer">
          {demo
            ? '示例不会产生 API 调用。'
            : view
              ? '这份对比保存在当前浏览器。'
              : '真实提问会发送给选中的服务商，可能产生 API 费用。仅手动保存的对比会写入浏览器。'}
        </p>
      </main>
      {popup?.type === 'settings' && (
        <Dialog title="模型设置" close={close}>
          <Settings specs={specs} active={popup.id} setSpecs={setSpecs} update={settings} />
        </Dialog>
      )}
      {popup?.type === 'model' && (
        <Dialog title={popup.current ? '切换模型' : '添加模型'} close={close}>
          <ModelPicker current={popup.current} specs={specs} apply={apply} close={close} />
        </Dialog>
      )}
      {popup?.type === 'confirm' && (
        <Dialog title="确认发送" close={close}>
          <p>
            将向以下 {targets.length} 个模型发送问题{draft.system ? '和系统提示词' : ''}。
          </p>
          <strong>{selectedInfo}</strong>
          <small>服务商可能按调用计费。确认后会替换对应栏的当前结果，未保存的内容将丢失。</small>
          <div className="row end">
            <button className="btn" onClick={close}>
              取消
            </button>
            <button className="btn primary" onClick={run}>
              确认并发送
            </button>
          </div>
        </Dialog>
      )}
      {popup?.type === 'saved' && (
        <Dialog title="已保存的对比" close={close}>
          <small>仅保存在当前浏览器，清除浏览器数据前请先导出重要内容。</small>
          {!saved.length && <p>暂无保存记录。完成一次对比后可手动保存。</p>}
          {saved.map((item) => (
            <div key={item.time} className="between saved-row">
              <button
                disabled={busy}
                onClick={() => {
                  setView(item)
                  close()
                }}
              >
                <strong>{item.prompt.slice(0, 72)}</strong>
                <small>
                  {new Date(item.time).toLocaleString()} · {item.answers.length} 个模型
                </small>
              </button>
              <button
                className="icon"
                title="删除记录"
                onClick={() => {
                  if (window.confirm('确定删除这条本地记录？')) {
                    if (
                      persist(readSaved().filter((x) => x.time !== item.time)) &&
                      view?.time === item.time
                    )
                      setView(undefined)
                  }
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </Dialog>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
