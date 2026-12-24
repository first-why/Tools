import { useState, useEffect, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowUpDown,
  ArchiveRestore,
  BookOpen,
  Box,
  Check,
  Clock3,
  CodeXml,
  Copy,
  Download,
  Feather,
  HardDrive,
  Languages,
  LibraryBig,
  Menu,
  MoreHorizontal,
  Palette,
  PenLine,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  X,
  BriefcaseBusiness,
  RotateCcw,
  Moon,
  Sun,
} from 'lucide-react'
import {
  variables,
  render,
  expandedLength,
  newCard,
  readLibrary,
  mergeLibrary,
  moveCategory,
  splitTags,
  type Library,
  type Card,
  type Fields,
} from './library'
import { seed } from './examples'
import './app.css'
const storageKey = 'promptbox:library:1'
function load(): { lib: Library; warning: string; raw: string | null } {
  try {
    const raw = localStorage.getItem(storageKey)
    return { lib: raw ? readLibrary(raw) : seed, warning: '', raw }
  } catch {
    return {
      lib: seed,
      warning: '本地存储不可用或数据损坏。当前修改只在本页有效，关闭前请导出备份。',
      raw: null,
    }
  }
}
const initial = load()
function save(name: string, value: string, type = 'text/plain') {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([value], { type: type + ';charset=utf-8' }))
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 15000)
}
async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const field = document.createElement('textarea')
    field.value = value
    field.style.position = 'fixed'
    field.style.opacity = '0'
    document.body.append(field)
    field.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      field.remove()
    }
  }
}
const icons = [Feather, BriefcaseBusiness, CodeXml, BookOpen, Languages, Palette]
function Icon({ card, lib }: { card: Card; lib: Library }) {
  const n = Math.max(lib.categories.indexOf(card.category), 0) % icons.length
  const I = icons[n]
  return (
    <span className={'badge tone' + n}>
      <I />
    </span>
  )
}
const filters = [
  ['全部提示词', LibraryBig],
  ['我的收藏', Star],
  ['最近使用', Clock3],
  ['回收站', Trash2],
] as const
type Filter = { tab: number; category?: string }
type Popup =
  | { kind: 'edit'; draft: Fields; editId?: string }
  | { kind: 'categories' | 'backup' | 'about' | 'sidebar' }
  | { kind: 'delete'; card: Card }
  | { kind: 'import'; incoming: Library }
const all: Filter = { tab: 0 }
function Modal({
  title,
  children,
  close,
  drawer = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  drawer?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      aria-label={title}
      className={drawer ? 'drawer' : ''}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current && !drawer) return
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-inner">
        {!drawer && (
          <div className="between">
            <h2>{title}</h2>
            <button className="icon" title="关闭" onClick={close}>
              <X />
            </button>
          </div>
        )}
        {children}
      </div>
    </dialog>
  )
}
function Editor({
  data,
  lib,
  saveDraft,
  cancel,
}: {
  data: Extract<Popup, { kind: 'edit' }>
  lib: Library
  saveDraft: (d: Fields) => void
  cancel: () => void
}) {
  const [title, setTitle] = useState(data.draft.title)
  const [body, setBody] = useState(data.draft.body)
  const [category, setCategory] = useState(data.draft.category)
  const [tags, setTags] = useState(data.draft.tags.join(' '))
  const area = useRef<HTMLTextAreaElement>(null)
  const names = variables(body)
  const tooLong = splitTags(tags).some((t) => t.length > 128)
  function addVariable() {
    const node = area.current!
    let n = 1
    while (names.some((v) => v.name === '变量' + n)) n++
    const start = node.selectionStart
    const label =
      node.value
        .slice(start, node.selectionEnd)
        .replace(/[\n{}|]/gu, '')
        .trim()
        .slice(0, 64) || '变量' + n
    setBody(body.slice(0, start) + '{{' + label + '}}' + body.slice(node.selectionEnd))
    requestAnimationFrame(() => {
      node.focus()
      node.setSelectionRange(start + 2, start + 2 + label.length)
    })
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (title.trim() && body.trim() && body.length <= 80000 && category.trim() && !tooLong)
          saveDraft({
            title: title.trim(),
            body: body.trim(),
            category: category.trim(),
            tags: splitTags(tags),
          })
      }}
    >
      <label>
        标题
        <input
          required
          autoFocus
          maxLength={100}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="给提示词起个容易找到的名字"
        />
      </label>
      <div className="pair">
        <label>
          分类
          <input
            list="categories"
            required
            maxLength={32}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="选择或输入新分类"
          />
          <datalist id="categories">
            {lib.categories.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </label>
        <label>
          标签
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="空格分隔，最多 12 个"
          />
        </label>
      </div>
      <div>
        <div className="between">
          <strong>提示词内容</strong>
          <button type="button" className="text" onClick={addVariable}>
            <Plus />
            插入变量
          </button>
        </div>
        <textarea
          aria-label="提示词内容"
          ref={area}
          spellCheck={false}
          maxLength={80000}
          required
          rows={9}
          placeholder="请围绕「{{主题}}」，给{{读者|职场新人}}写一篇文章…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <small>
          用 {'{{名称}}'} 留出填写位置，用 {'{{名称|示例}}'} 设置默认内容。重复变量只需填写一次。
        </small>
      </div>
      {names.length > 0 && (
        <div className="row">
          {names.map((v) => (
            <span className="tag" key={v.name}>
              {v.name}
            </span>
          ))}
        </div>
      )}
      {tooLong && <small className="red">单个标签最长 128 个字符</small>}
      <div className="row end">
        <button type="button" className="btn" onClick={cancel}>
          取消
        </button>
        <button
          type="submit"
          className="btn primary"
          disabled={!title.trim() || !body.trim() || !category.trim() || tooLong || body.length > 80000}
        >
          <Check />
          保存提示词
        </button>
      </div>
    </form>
  )
}
function CategoryManager({ lib, change }: { lib: Library; change: (x: Library) => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  function reset() {
    setCurrent('')
    setNext('')
    setTarget('')
    setError('')
    setRemoving(false)
  }
  function submit() {
    try {
      const name = next.trim()
      if (current) change(moveCategory(lib, current, removing ? target : name, removing))
      else if (lib.categories.includes(name)) throw Error('分类已存在')
      else change({ ...lib, categories: [...lib.categories, name] })
      reset()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <div className="stack">
      <div>
        {lib.categories.map((n, i) => (
          <div className="between category-line" key={n}>
            <div className="row">
              <i className={'dot tone' + (i % 6)} />
              {n}
              <small>{lib.cards.filter((c) => c.category === n).length}</small>
            </div>
            <div className="row">
              <button
                className="icon"
                title={'重命名 ' + n}
                onClick={() => {
                  reset()
                  setCurrent(n)
                  setNext(n)
                }}
              >
                <PenLine />
              </button>
              <button
                className="icon"
                disabled={lib.categories.length === 1}
                title={'删除 ' + n}
                onClick={() => {
                  reset()
                  setCurrent(n)
                  setRemoving(true)
                  setTarget(lib.categories.find((c) => c !== n) || '')
                }}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        ))}
      </div>
      {removing ? (
        <label>
          删除「{current}」，将其中的提示词移至
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {lib.categories
              .filter((n) => n !== current)
              .map((n) => (
                <option key={n}>{n}</option>
              ))}
          </select>
        </label>
      ) : (
        <label>
          {current ? '修改「' + current + '」的名称' : '新建分类'}
          <input
            maxLength={32}
            value={next}
            placeholder="分类名称"
            onChange={(e) => setNext(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && next.trim() && !e.nativeEvent.isComposing) submit()
            }}
          />
        </label>
      )}
      <div className="row end">
        <small className="red">{error}</small>
        {current && (
          <button className="btn" onClick={reset}>
            取消
          </button>
        )}
        <button className="btn primary" onClick={submit} disabled={removing ? !target : !next.trim()}>
          {removing ? '迁移并删除' : current ? '确认重命名' : '添加分类'}
        </button>
      </div>
    </div>
  )
}
type Ops = {
  edit: (d: Card, duplicate?: boolean) => void
  remove: (card: Card) => void
  patch: (d: Partial<Card>) => void
  copied: (id: string) => void
  notify: (s: string) => void
}
function Detail({ card, lib, ops }: { card: Card; lib: Library; ops: Ops }) {
  const [source, setSource] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const vars = variables(card.body)
  const filled = Object.fromEntries(
    vars.map((v) => [v.name, Object.hasOwn(values, v.name) ? values[v.name] : v.example]),
  )
  const missing = vars.filter((v) => !filled[v.name]?.trim())
  const large = !source && expandedLength(card.body, filled) > 1000000
  const output = source ? card.body : large ? '' : render(card.body, filled)
  const [options, setOptions] = useState(false)
  const starred = card.star
  const locked = card.deleted !== 0
  function ready() {
    if (large) return false
    if (!source && missing.length) {
      ops.notify('请填写「' + missing[0].name + '」，或切换到原始模板')
      return false
    }
    return true
  }
  async function useCard() {
    if (!ready()) return
    if (await copy(output)) {
      ops.notify(source ? '已复制原始模板' : '已复制提示词')
      ops.copied(card.id)
    } else ops.notify('复制受限，请在下方预览中手动选择文字')
  }
  return (
    <section className="detail" aria-label="提示词详情">
      <div className="detail-title">
        <div className="between">
          <div className="row">
            <Icon lib={lib} card={card} />
            <span className="category-name">{card.category}</span>
          </div>
          {!locked && (
            <div className="row tight">
              <button
                className={'icon ' + (starred ? 'gold' : '')}
                title={starred ? '取消收藏' : '加入收藏'}
                aria-pressed={starred}
                onClick={() => ops.patch({ star: !starred })}
              >
                <Star fill={starred ? 'currentColor' : 'none'} />
              </button>
              <button className="icon" title="编辑提示词" onClick={() => ops.edit(card)}>
                <PenLine />
              </button>
              <div className="more">
                <button
                  className="icon"
                  aria-expanded={options}
                  title="更多操作"
                  onClick={() => setOptions(!options)}
                >
                  <MoreHorizontal />
                </button>
                {options && (
                  <>
                    <button
                      className="dismiss"
                      tabIndex={-1}
                      aria-label="收起更多操作"
                      onClick={() => setOptions(false)}
                    />
                    <div className="popover" onClick={() => setOptions(false)}>
                      <button onClick={() => ops.edit(card, true)}>
                        <Copy />
                        创建副本
                      </button>
                      <button
                        disabled={large}
                        onClick={() => {
                          if (ready()) save(card.title + '.txt', output)
                        }}
                      >
                        <Download />
                        导出当前文本
                      </button>
                      <button className="red" onClick={() => ops.remove(card)}>
                        <Trash2 />
                        移至回收站
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
        <h2>{card.title}</h2>
        <div className="row tags">
          {card.tags.map((tag) => (
            <span className="tag" key={tag}>
              # {tag}
            </span>
          ))}
          <small>
            {card.copies ? '复制过 ' + card.copies + ' 次' : !card.updated ? '内置模板' : '自建模板'}
          </small>
        </div>
      </div>
      {!locked && vars.length > 0 && (
        <div className="variables">
          <div className="between">
            <h3>
              <SlidersHorizontal />
              填写变量 <span>{vars.length}</span>
            </h3>
            <button
              className="text muted"
              onClick={() => {
                setValues({})
                setSource(false)
              }}
            >
              <RotateCcw />
              重置
            </button>
          </div>
          <div className="field-grid">
            {vars.map((v, i) => (
              <label
                key={v.name}
                className={
                  (i === 0 && vars.length % 2) ||
                  filled[v.name].length > 60 ||
                  /文本|记录|原文|代码|片段|信息|描述/.test(v.name)
                    ? 'wide'
                    : ''
                }
              >
                {v.name}
                <textarea
                  rows={/文本|原文|记录|代码|片段|信息|描述/.test(v.name) ? 3 : 1}
                  value={filled[v.name]}
                  placeholder={'填写' + v.name}
                  onChange={(e) => {
                    setValues({ ...values, [v.name]: e.target.value })
                    setSource(false)
                  }}
                />
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="preview">
        <div className="between">
          <div className="tabs">
            <button className={!source ? 'active' : ''} onClick={() => setSource(false)}>
              实时预览
            </button>
            <button className={source ? 'active' : ''} onClick={() => setSource(true)}>
              原始模板
            </button>
          </div>
          <small>{large ? '过长' : output.length + ' 字符'}</small>
        </div>
        <div className="paper" data-testid="preview">
          {large
            ? '变量展开后超过 100 万字符，请缩短输入或切换到原始模板。'
            : source
              ? output
              : card.body
                  .split(/(\{\{[^{}]+\}\})/gu)
                  .map((part, i) =>
                    part.startsWith('{{') ? <mark key={i}>{render(part, filled)}</mark> : part,
                  )}
        </div>
      </div>
      {locked ? (
        <div className="row foot">
          <button className="btn" onClick={() => ops.remove(card)}>
            <Trash2 />
            永久删除
          </button>
          <button
            className="btn primary"
            onClick={() => {
              ops.patch({ deleted: 0 })
              ops.notify('已恢复提示词')
            }}
          >
            <ArchiveRestore />
            恢复
          </button>
        </div>
      ) : (
        <div className="foot">
          {missing.length > 0 && !source && (
            <small>还有 {missing.length} 个变量待填，复制带占位符的文本请选「原始模板」。</small>
          )}
          <div className="row">
            <button className="btn primary copy-main" disabled={large} onClick={useCard}>
              <Copy />
              {source ? '复制原始模板' : '复制提示词'}
            </button>
            <button
              title="导出 TXT，可导入 AI-Compare"
              className="btn export"
              disabled={large}
              onClick={() => {
                if (ready()) save(card.title + '.txt', output)
              }}
            >
              <Download />
              TXT
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function App() {
  const [lib, setLib] = useState(initial.lib)
  const [warning, setWarning] = useState(initial.warning)
  const raw = useRef(initial.raw)
  const latest = useRef(initial.lib)
  const [filter, setFilter] = useState<Filter>(all)
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('updated')
  const [detail, setDetail] = useState(false)
  const [popup, setPopup] = useState<Popup>()
  const [message, setMessage] = useState('')
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('promptbox:theme') === 'dark'
    } catch {
      return false
    }
  })
  const timer = useRef(0)
  const search = useRef<HTMLInputElement>(null)
  const importFile = useRef<HTMLInputElement>(null)
  function notify(m: string) {
    setMessage(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(''), 2700)
  }
  function change(data: Library) {
    latest.current = data
    setLib(data)
    if (initial.warning) return
    try {
      if (localStorage.getItem(storageKey) !== raw.current) {
        setWarning('其他标签页已修改过库。请先备份本页，再刷新并合并导入。')
        return
      }
      const value = JSON.stringify(data)
      localStorage.setItem(storageKey, value)
      raw.current = value
      setWarning('')
    } catch {
      setWarning('本地空间不足，修改暂时只在本页有效。请导出备份。')
    }
  }
  const cards = lib.cards
    .filter((c) => {
      if (filter.tab === 3) return !!c.deleted
      return (
        !c.deleted &&
        (filter.tab !== 1 || c.star) &&
        (filter.tab !== 2 || c.used > 0) &&
        (!filter.category || filter.category === c.category)
      )
    })
    .filter((c) =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((word) =>
          [c.title, c.category, c.body, ...c.tags].join(' ').toLowerCase().includes(word),
        ),
    )
    .sort((a, b) =>
      filter.tab === 3
        ? b.deleted - a.deleted
        : filter.tab === 2
          ? b.used - a.used
          : sort === 'popular'
            ? b.copies - a.copies
            : sort === 'name'
              ? a.title.localeCompare(b.title, 'zh-CN')
              : b.updated - a.updated,
    )
  const current = cards.find((c) => c.id === selected) || cards[0]
  const { categories } = lib
  const tabs = filters.map(([label, icon], i) => ({
    label,
    icon,
    count: lib.cards.filter((c) =>
      i === 3 ? c.deleted : !c.deleted && (i === 0 || (i === 1 && c.star) || (i === 2 && c.used > 0)),
    ).length,
  }))
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    try {
      localStorage.setItem('promptbox:theme', dark ? 'dark' : 'light')
    } catch {}
  }, [dark])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!popup && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setDetail(false)
        requestAnimationFrame(() => {
          search.current?.focus()
          search.current?.select()
        })
      }
      if (e.key === 'Escape' && !popup) {
        setDetail(false)
        setQuery('')
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [popup])
  function go(f: Filter) {
    setFilter(f)
    setQuery('')
    setSelected('')
    setDetail(false)
    setPopup(undefined)
  }
  function upsert(card: Card) {
    change({
      ...lib,
      cards: lib.cards.some((c) => c.id === card.id)
        ? lib.cards.map((c) => (c.id === card.id ? card : c))
        : [card, ...lib.cards],
      categories: categories.includes(card.category) ? categories : [...categories, card.category],
    })
  }
  function newPrompt() {
    setPopup({
      kind: 'edit',
      draft: { title: '', category: filter.category || categories[0], tags: [], body: '' },
    })
  }
  const close = () => setPopup(undefined)
  const restoreKey = 'active:' + (current?.id || '') + ':' + (current?.updated || 0)
  const side = (
    <aside>
      <div className="brand">
        <span>
          <Box />
        </span>
        PromptBox
        <button className="icon mobile" title="关闭菜单" onClick={close}>
          <X />
        </button>
      </div>
      <nav>
        {tabs.map(({ label, icon: I, count }, i) => (
          <button
            key={label}
            className={!filter.category && filter.tab === i ? 'active' : ''}
            onClick={() => go({ tab: i })}
          >
            <I />
            {label}
            <small>{count}</small>
          </button>
        ))}
      </nav>
      <div className="between side-title">
        我的分类
        <button className="icon" title="管理分类" onClick={() => setPopup({ kind: 'categories' })}>
          <Settings2 />
        </button>
      </div>
      <nav className="categories">
        {categories.map((n, i) => (
          <button
            key={n}
            className={filter.category === n ? 'active' : ''}
            onClick={() => go({ tab: 0, category: n })}
          >
            <i className={'dot tone' + (i % 6)} />
            <span>{n}</span>
            <small>{lib.cards.filter((c) => !c.deleted && c.category === n).length}</small>
          </button>
        ))}
      </nav>
      <div className="side-bottom">
        <button className="backup" onClick={() => setPopup({ kind: 'backup' })}>
          <HardDrive />
          备份与导入
        </button>
        <div className="between">
          <button className="device" onClick={() => setPopup({ kind: 'about' })}>
            <i />
            {warning ? '临时模式' : '仅保存在本机'}
          </button>
          <button className="icon" title="切换主题" onClick={() => setDark(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </div>
    </aside>
  )
  return (
    <div className={'app ' + (detail && current ? 'view-detail' : '')}>
      <div className="left">{side}</div>
      <main>
        <header className="mobile between">
          <button
            title={detail && current ? '返回列表' : '打开菜单'}
            className="icon"
            onClick={() => (detail && current ? setDetail(false) : setPopup({ kind: 'sidebar' }))}
          >
            {detail && current ? <ArrowLeft /> : <Menu />}
          </button>
          PromptBox
          <button title="新建提示词" className="icon" onClick={newPrompt}>
            <Plus />
          </button>
        </header>
        {warning && (
          <div role="alert" className="warning">
            {warning}
            <button className="text" onClick={() => setPopup({ kind: 'backup' })}>
              立即备份
            </button>
          </div>
        )}
        <div className="columns">
          <section className="library">
            <div className="between">
              <h1>{filter.category || ['提示词库', '我的收藏', '最近使用', '回收站'][filter.tab]}</h1>
              <button className="btn primary add" onClick={newPrompt}>
                <Plus />
                新建提示词
              </button>
            </div>
            <div className="search">
              <Search />
              <input
                type="search"
                autoComplete="off"
                spellCheck={false}
                ref={search}
                value={query}
                placeholder="搜索标题、内容或标签"
                onChange={(e) => {
                  setQuery(e.target.value)
                  setSelected('')
                }}
              />
              {!query && <kbd>Ctrl K</kbd>}
            </div>
            <div className="between summary">
              <small>共 {cards.length} 条</small>
              {filter.tab < 2 && (
                <label className="sort">
                  <ArrowUpDown />
                  <select
                    aria-label="排序"
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value)
                      setSelected(current?.id || '')
                    }}
                  >
                    <option value="updated">最近编辑</option>
                    <option value="popular">使用最多</option>
                    <option value="name">标题排序</option>
                  </select>
                </label>
              )}
            </div>
            <div className="list">
              {cards.map((c) => (
                <article className={c === current ? 'picked' : ''} key={c.id}>
                  <button
                    className="card-content"
                    onClick={() => {
                      setSelected(c.id)
                      setDetail(true)
                    }}
                  >
                    <span className="row">
                      <Icon lib={lib} card={c} />
                      <b>{c.title}</b>
                    </span>
                    <p>{c.body.replace(/\{\{([^|{}]+)\|[^{}]*\}\}/g, '{{$1}}')}</p>
                    <span className="row meta">
                      {c.category}
                      <i />
                      {variables(c.body).length} 个变量
                    </span>
                  </button>
                  {!c.deleted && (
                    <button
                      title={c.star ? '取消收藏' : '加入收藏'}
                      aria-label={(c.star ? '取消收藏 ' : '收藏 ') + c.title}
                      className={'icon card-star ' + (c.star ? 'gold' : '')}
                      onClick={() => {
                        upsert({ ...c, star: !c.star })
                        setSelected(current?.id || '')
                      }}
                    >
                      <Star fill={c.star ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </article>
              ))}
              {!cards.length && (
                <div className="empty">
                  <Search />
                  <strong>
                    {query
                      ? '没有找到匹配的提示词'
                      : filter.tab === 1
                        ? '点击星标收藏提示词'
                        : filter.tab === 2
                          ? '复制后的提示词会出现在这里'
                          : filter.tab === 3
                            ? '回收站为空'
                            : '这个分类还是空的'}
                  </strong>
                  <button className="text" onClick={() => go(all)}>
                    查看全部提示词
                  </button>
                </div>
              )}
            </div>
          </section>
          {current ? (
            <Detail
              key={restoreKey}
              lib={lib}
              card={current}
              ops={{
                notify,
                copied: (id) => {
                  // Clipboard permission dialogs can outlive the original view or edit.
                  const data = latest.current
                  if (!data.cards.some((c) => c.id === id && !c.deleted)) return
                  change({
                    ...data,
                    cards: data.cards.map((c) =>
                      c.id === id ? { ...c, used: Date.now(), copies: c.copies + 1 } : c,
                    ),
                  })
                },
                patch: (d) => {
                  upsert({ ...current, ...d })
                  setSelected(current.id)
                },
                edit: (c, duplicate) =>
                  setPopup({
                    kind: 'edit',
                    draft: { ...c, title: duplicate ? c.title.slice(0, 93) + ' · 副本' : c.title },
                    editId: duplicate ? undefined : c.id,
                  }),
                remove: (c) => {
                  if (c.deleted) setPopup({ kind: 'delete', card: c })
                  else {
                    upsert({ ...c, deleted: Date.now() })
                    setDetail(false)
                    notify('已移至回收站，可随时恢复')
                  }
                },
              }}
            />
          ) : (
            <div className="empty blank">
              <Box />
              <strong>选择一条提示词，或开始新建</strong>
              <button className="btn" onClick={newPrompt}>
                <Plus />
                新建
              </button>
            </div>
          )}
        </div>
      </main>
      <input
        hidden
        ref={importFile}
        type="file"
        accept=".json,application/json"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            if (f.size > 16 * 1024 * 1024) throw Error()
            const incoming = readLibrary(await f.text())
            setPopup({ kind: 'import', incoming })
          } catch {
            close()
            notify('导入失败，请使用有效的 PromptBox 备份（16 MB 以内）')
          }
        }}
      />
      {popup && (
        <Modal
          key={popup.kind}
          title={
            popup.kind === 'edit' && !popup.editId
              ? '新建提示词'
              : {
                  edit: '编辑提示词',
                  categories: '管理分类',
                  backup: '备份与导入',
                  about: '关于 PromptBox',
                  sidebar: '菜单',
                  delete: '永久删除',
                  import: '合并备份',
                }[popup.kind]
          }
          drawer={popup.kind === 'sidebar'}
          close={close}
        >
          {popup.kind === 'sidebar' && side}
          {popup.kind === 'edit' && (
            <Editor
              data={popup}
              lib={lib}
              cancel={close}
              saveDraft={(d) => {
                const old = lib.cards.find((c) => c.id === popup.editId)
                const c = old ? { ...old, ...d, updated: Date.now() } : newCard(d)
                upsert(c)
                go(all)
                setSelected(c.id)
                setDetail(true)
                notify('已保存提示词')
              }}
            />
          )}
          {popup.kind === 'categories' && (
            <CategoryManager
              lib={lib}
              change={(x) => {
                change(x)
                setFilter(all)
                setSelected('')
              }}
            />
          )}
          {popup.kind === 'backup' && (
            <div className="stack">
              <p>
                备份包含 {lib.cards.length}{' '}
                条提示词（含回收站）、分类和使用记录。临时填写的变量不会写入备份。
              </p>
              <button
                className="btn primary"
                onClick={() => {
                  save(
                    'PromptBox-' + new Date().toISOString().slice(0, 10) + '.json',
                    JSON.stringify(lib, null, 2),
                    'application/json',
                  )
                  close()
                }}
              >
                <Download />
                导出 JSON 备份
              </button>
              <button className="btn" onClick={() => importFile.current?.click()}>
                <Upload />
                导入 JSON 备份
              </button>
              <small>
                备份是明文文件，请妥善保管。切换浏览器、移动 HTML 文件或清除浏览器数据前，请先导出。
              </small>
            </div>
          )}
          {popup.kind === 'import' && (
            <div className="stack">
              <p>
                已读取 {popup.incoming.cards.length}{' '}
                条提示词。保留现有数据，相同内容会跳过，有改动的版本会另存。
              </p>
              <div className="row end">
                <button className="btn" onClick={close}>
                  取消
                </button>
                <button
                  className="btn primary"
                  onClick={() => {
                    const next = mergeLibrary(lib, popup.incoming)
                    change(next)
                    go(all)
                    notify('已新增 ' + (next.cards.length - lib.cards.length) + ' 条提示词')
                  }}
                >
                  合并导入
                </button>
              </div>
            </div>
          )}
          {popup.kind === 'about' && (
            <div className="stack">
              <p>PromptBox 1.0 · MIT 许可</p>
              <p>
                提示词和分类保存在当前浏览器的本地存储中。此工具不联网，也不会向模型发送任何内容。建议定期导出
                JSON 备份。
              </p>
              <button
                className="btn"
                onClick={() =>
                  save(
                    'licenses.txt',
                    (document.getElementById('licenses') as HTMLTemplateElement).content.textContent ||
                      '',
                  )
                }
              >
                下载开源许可
              </button>
            </div>
          )}
          {popup.kind === 'delete' && (
            <div className="stack">
              <p>永久删除「{popup.card.title}」？此操作无法撤销。</p>
              <div className="row end">
                <button className="btn" onClick={close}>
                  取消
                </button>
                <button
                  className="btn danger"
                  onClick={() => {
                    change({ ...lib, cards: lib.cards.filter((c) => c.id !== popup.card.id) })
                    setDetail(false)
                    close()
                    notify('已永久删除')
                  }}
                >
                  确认永久删除
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
