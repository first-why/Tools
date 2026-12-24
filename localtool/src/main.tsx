import { createRoot } from 'react-dom/client'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Download,
  Grid2X2,
  History,
  Info,
  Languages,
  LayoutGrid,
  List,
  Menu,
  Moon,
  Search,
  SearchX,
  ShieldCheck,
  Star,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react'
import { categories, findTool, groupList, tools, type Tool } from './catalog'
import { Mark, Toolbox } from './Illustration'
import { AppContext, usePref, useUI, type Translator } from './ui'
import { saveText } from './lib'
import { ImageTools } from './tools/ImageTools'
import { PdfTools } from './tools/PdfTools'
import { TextTools } from './tools/TextTools'
import { DevTools } from './tools/DevTools'
import { DailyTools } from './tools/DailyTools'
import './styles.css'
import './workspace.css'

const panels = { image: ImageTools, pdf: PdfTools, text: TextTools, dev: DevTools, daily: DailyTools }
const views = {
  all: ['全部工具', 'All tools', LayoutGrid],
  favorites: ['我的收藏', 'Favorites', Star],
  history: ['最近使用', 'Recent', History],
  ...categories,
} as const
type View = keyof typeof views
type Modal = 'about' | 'offline' | null
const chinese: Translator = (zh) => zh
const english: Translator = (_, en) => en
const route = () => location.hash.slice(1)
const isView = (id: string): id is View => Object.hasOwn(views, id)

function ToolIcon({ tool }: { tool: Tool }) {
  const Icon = tool.icon
  return (
    <span className={'tool-icon ' + tool.color}>
      <Icon aria-hidden="true" />
    </span>
  )
}

function InfoModal({ modal, close }: { modal: Modal; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useUI()
  useEffect(() => {
    if (modal) ref.current?.showModal()
    else ref.current?.close()
  }, [modal])
  return (
    <dialog
      className="dialog"
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      {modal && (
        <section>
          <div className="row space">
            <Mark />
            <button className="icon-btn" onClick={close} aria-label={t('关闭', 'Close')}>
              <X />
            </button>
          </div>
          <h2 id="dialog-title">
            {modal === 'about'
              ? t('关于 LocalTool', 'About LocalTool')
              : t('如何离线使用', 'Using LocalTool offline')}
          </h2>
          {modal === 'about' ? (
            <>
              <p>
                {t(
                  'LocalTool 是一套开源的本地工具，包含图片、PDF、文本、开发和日常实用工具。',
                  'LocalTool is an open-source collection of image, PDF, text, developer and everyday tools.',
                )}
              </p>
              <p>
                {t(
                  '用 Ctrl / ⌘ + K 快速搜索，点击星标收藏工具。搜索支持中英文和关键词。',
                  'Use Ctrl / ⌘ + K to search in English or Chinese. Click a star to keep a favorite.',
                )}
              </p>
              <p>
                {t(
                  '版本 1.0.0 · MIT 许可 · first-why/Tools',
                  'Version 1.0.0 · MIT license · first-why/Tools',
                )}
              </p>
              {document.getElementById('notices') && (
                <button
                  className="btn"
                  onClick={() =>
                    saveText(
                      (document.getElementById('notices') as HTMLTemplateElement).content.textContent ||
                        '',
                      'LocalTool-licenses.txt',
                    )
                  }
                >
                  <Download />
                  {t('开源依赖许可', 'Third-party notices')}
                </button>
              )}
            </>
          ) : (
            <>
              <p>
                {t(
                  '将 LocalTool.html 保存到电脑上，用新版 Edge、Chrome 或 Firefox 打开。即使没有网络，所有工具也能正常运行。',
                  'Save LocalTool.html to your computer and open it in a recent Edge, Chrome or Firefox browser, even without a network connection.',
                )}
              </p>
              <p>
                {t(
                  '处理过程不上传文件。这里只记录外观、语言、收藏和使用过的工具名称。离开工具前，请复制或下载需要的结果。',
                  'Files stay on your device. Only preferences, favorites and recent tool names are kept. Save the results you need before leaving a tool.',
                )}
              </p>
              <p className="success">
                <ShieldCheck />
                {location.protocol === 'file:'
                  ? t('当前正在使用本地离线版', 'Running from a local file')
                  : t(
                      '当前为浏览器预览，请另存离线文件',
                      'Preview mode. Use the standalone file for offline access.',
                    )}
              </p>
            </>
          )}
        </section>
      )}
    </dialog>
  )
}

function MenuItem({
  Icon,
  label,
  selected,
  onClick,
  count,
}: {
  Icon: LucideIcon
  label: string
  selected: boolean
  onClick: () => void
  count?: number
}) {
  return (
    <button
      className={'nav-item ' + (selected ? 'selected' : '')}
      aria-current={selected ? 'page' : undefined}
      onClick={onClick}
    >
      <Icon />
      <span>{label}</span>
      {count !== undefined && <small>{count}</small>}
    </button>
  )
}

function SearchField({
  searchRef,
  query,
  change,
  openFirst,
}: {
  searchRef: RefObject<HTMLInputElement | null>
  query: string
  change: (value: string) => void
  openFirst: () => void
}) {
  const { t } = useUI()
  return (
    <div className="search">
      <Search size={19} />
      <input
        spellCheck={false}
        autoComplete="off"
        ref={searchRef}
        value={query}
        aria-label={t('搜索工具', 'Search tools')}
        placeholder={t('搜索工具或关键词…', 'Search tools or keywords…')}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter' && query.trim()) openFirst()
          if (e.key === 'Escape') {
            change('')
            e.currentTarget.blur()
          }
        }}
      />
      {query ? (
        <button
          className="icon-btn"
          aria-label={t('清除搜索', 'Clear search')}
          onClick={() => {
            change('')
            searchRef.current?.focus()
          }}
        >
          <X />
        </button>
      ) : (
        <kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
      )}
    </div>
  )
}

function App() {
  const [current, setCurrent] = useState(route)
  const [lang, setLang] = usePref('lang', 'zh')
  const [dark, setDark] = usePref('dark', window.matchMedia('(prefers-color-scheme: dark)').matches)
  const [starred, setStarred] = usePref<string[]>('favorites', [])
  const [recents, setRecents] = usePref<string[]>('recent', [])
  const [list, setList] = usePref('list', false)
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState('')
  const [modal, setModal] = useState<Modal>(null)
  const [menu, setMenu] = useState(false)
  const mobileMenu = useRef<HTMLDialogElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const timer = useRef<number>(0)
  const here = findTool(current)
  const last = useRef<View>('all')
  const view: View = isView(current) ? current : here ? last.current : 'all'
  const t: Translator = lang === 'en' ? english : chinese
  const navTitle = t(views[view][0], views[view][1])
  const keyword = query.trim().toLowerCase()
  const fromIds = (ids: string[]) => ids.map(findTool).filter((v): v is Tool => !!v)
  const shown = keyword
    ? tools.filter((tool) => {
        const haystack = [
          ...tool.title,
          ...tool.summary,
          tool.id,
          tool.keywords,
          ...categories[tool.group].slice(0, 2),
        ]
          .join(' ')
          .toLowerCase()
        return keyword.split(/\s+/).every((word) => haystack.includes(word))
      })
    : view === 'favorites'
      ? fromIds(starred)
      : view === 'history'
        ? fromIds(recents)
        : tools.filter((tool) => view === 'all' || tool.group === view)
  const active = keyword ? undefined : here
  const Panel = here && panels[here.group]
  const notify = (message: string) => {
    setToast(message)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3100)
  }

  useLayoutEffect(() => {
    function update() {
      setCurrent(route())
      setQuery('')
      setMenu(false)
      window.scrollTo(0, 0)
    }
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.code === 'KeyK' || e.key.toLowerCase() === 'k') &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      }
    }
    const prevent = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    window.addEventListener('hashchange', update)
    window.addEventListener('keydown', key)
    window.addEventListener('dragover', prevent)
    window.addEventListener('drop', prevent)
    return () => {
      window.removeEventListener('hashchange', update)
      window.removeEventListener('keydown', key)
      window.removeEventListener('dragover', prevent)
      window.removeEventListener('drop', prevent)
    }
  }, [])
  useEffect(() => {
    if (here) setRecents((old) => [here.id, ...old.filter((x) => x !== here.id)].slice(0, 10))
    else last.current = view
  }, [here, view, setRecents])
  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.title =
      (here ? t(here.title[0], here.title[1]) : t('离线万能工具箱', 'Offline toolbox')) + ' · LocalTool'
  }, [dark, lang, here])
  useEffect(() => {
    if (menu) mobileMenu.current?.showModal()
    else mobileMenu.current?.close()
  }, [menu])

  function go(id: string) {
    setQuery('')
    setMenu(false)
    location.hash = id
    window.scrollTo(0, 0)
    searchRef.current?.blur()
  }
  function starButton(tool: Tool) {
    const favorite = starred.includes(tool.id)
    const label = favorite ? t('取消收藏', 'Remove favorite') : t('收藏工具', 'Add favorite')
    return (
      <button
        className={'icon-btn star ' + (favorite ? 'saved' : '')}
        title={label}
        aria-label={label + ' ' + t(tool.title[0], tool.title[1])}
        aria-pressed={favorite}
        onClick={() =>
          setStarred((old) => (favorite ? old.filter((id) => id !== tool.id) : [tool.id, ...old]))
        }
      >
        <Star fill={favorite ? 'currentColor' : 'none'} />
      </button>
    )
  }

  const side = (
    <aside>
      <div className="brand-row">
        <button className="brand" onClick={() => go('all')}>
          <Mark />
          LocalTool
        </button>
        <button
          className="mobile-only icon-btn"
          onClick={() => setMenu(false)}
          aria-label={t('关闭菜单', 'Close menu')}
        >
          <X />
        </button>
      </div>
      <nav aria-label={t('工具导航', 'Tools')}>
        {(['all', 'favorites', 'history'] as const).map((id) => (
          <MenuItem
            key={id}
            Icon={views[id][2]}
            label={t(views[id][0], views[id][1])}
            selected={!here && !keyword && view === id}
            onClick={() => go(id)}
          />
        ))}
        <div className="category-label">{t('工具分类', 'Categories')}</div>
        {groupList.map((id) => (
          <MenuItem
            key={id}
            Icon={views[id][2]}
            label={t(views[id][0], views[id][1])}
            selected={!keyword && (here ? here.group === id : view === id)}
            count={tools.filter((tool) => tool.group === id).length}
            onClick={() => go(id)}
          />
        ))}
      </nav>
      <div className="side-footer">
        <button
          className="nav-item"
          onClick={() => {
            setMenu(false)
            setModal('offline')
          }}
        >
          <CircleHelp />
          {t('离线使用指南', 'Offline guide')}
        </button>
        <button
          className="nav-item"
          onClick={() => {
            setMenu(false)
            setModal('about')
          }}
        >
          <Info />
          {t('关于', 'About')} LocalTool<small>v1.0</small>
        </button>
      </div>
    </aside>
  )

  return (
    <AppContext.Provider value={{ t, notify }}>
      <div className="desktop-side">{side}</div>
      <dialog
        ref={mobileMenu}
        className="mobile-side"
        onCancel={() => setMenu(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setMenu(false)
        }}
      >
        {menu && side}
      </dialog>
      <div className="app-body">
        <header className="site-header">
          <div className="inner topbar">
            <button
              className="mobile-only icon-btn"
              onClick={() => setMenu(true)}
              aria-label={t('打开菜单', 'Open menu')}
            >
              <Menu />
            </button>
            <SearchField
              searchRef={searchRef}
              query={query}
              change={(s) => {
                setQuery(s)
                window.scrollTo(0, 0)
              }}
              openFirst={() => shown[0] && go(shown[0].id)}
            />
            <div className="top-actions">
              <button
                className="local-label"
                onClick={() => setModal('offline')}
                title={t('离线使用指南', 'Offline guide')}
              >
                <ShieldCheck />
                <span>{t('本地处理', 'On device')}</span>
              </button>
              <div className="divider" />
              <button
                className="icon-btn"
                onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}
                title={lang === 'en' ? '切换到中文' : 'Switch to English'}
              >
                <Languages />
              </button>
              <button
                className="icon-btn"
                onClick={() => setDark(!dark)}
                title={dark ? t('浅色模式', 'Light mode') : t('深色模式', 'Dark mode')}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
            </div>
          </div>
        </header>
        <main className="inner">
          {here && (
            <div hidden={!!keyword}>
              <button className="link back" onClick={() => go(view)}>
                <ArrowLeft />
                {navTitle}
              </button>
              <div className="tool-heading">
                <ToolIcon tool={here} />
                <div>
                  <h1>{t(here.title[0], here.title[1])}</h1>
                  <p>{t(here.summary[0], here.summary[1])}</p>
                </div>
                {starButton(here)}
              </div>
              <section className="workspace" data-tool={here.id} key={here.id}>
                {Panel && <Panel id={here.id} />}
              </section>
              <div className="privacy">
                <ShieldCheck />
                {t(
                  '所有处理在本机完成，离开前请保存结果。',
                  'Processed locally. Save your results before leaving.',
                )}
              </div>
            </div>
          )}
          {!active && (
            <>
              {view === 'all' && !keyword && !here && (
                <div className="hero">
                  <div className="hero-copy">
                    <h1>{t('离线万能工具箱', 'Offline toolbox')}</h1>
                    <p>
                      {t(
                        '20 款实用工具，无需联网，文件始终留在你的设备上。',
                        '20 handy tools. No internet needed. Your files stay on your device.',
                      )}
                    </p>
                  </div>
                  <Toolbox />
                </div>
              )}
              <div className="view-heading">
                <h2>
                  {keyword ? t('搜索结果', 'Search results') : navTitle}
                  <span>{shown.length}</span>
                </h2>
                <div className="row">
                  {view === 'history' && !keyword && shown.length > 0 && (
                    <button className="link muted" onClick={() => setRecents([])}>
                      {t('清空记录', 'Clear history')}
                    </button>
                  )}
                  <div className="switch-view">
                    <button
                      className={!list ? 'active' : ''}
                      aria-pressed={!list}
                      title={t('网格视图', 'Grid view')}
                      onClick={() => setList(false)}
                    >
                      <Grid2X2 />
                    </button>
                    <button
                      className={list ? 'active' : ''}
                      aria-pressed={list}
                      title={t('列表视图', 'List view')}
                      onClick={() => setList(true)}
                    >
                      <List />
                    </button>
                  </div>
                </div>
              </div>
              {shown.length ? (
                <div className={'catalog ' + (list ? 'list' : 'grid')}>
                  {shown.map((tool) => (
                    <article key={tool.id} className="card">
                      <a
                        className="card-main"
                        href={'#' + tool.id}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && !e.shiftKey) {
                            e.preventDefault()
                            go(tool.id)
                          }
                        }}
                      >
                        <ToolIcon tool={tool} />
                        <div className="card-text">
                          <h3>{t(tool.title[0], tool.title[1])}</h3>
                          <p>{t(tool.summary[0], tool.summary[1])}</p>
                        </div>
                        {list && <ChevronRight className="chevron" />}
                      </a>
                      {starButton(tool)}
                    </article>
                  ))}
                </div>
              ) : (
                <div className="blank">
                  {keyword ? <SearchX /> : view === 'favorites' ? <Star /> : <Clock3 />}
                  <h3>
                    {keyword
                      ? t('没找到匹配的工具', 'No matching tools')
                      : view === 'favorites'
                        ? t('点击星标，把常用工具放在这里', 'Star tools to find them here')
                        : t('还没有使用记录', 'No recently used tools')}
                  </h3>
                  <button className="btn" onClick={() => go('all')}>
                    {t('浏览全部工具', 'Browse all tools')}
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      <InfoModal modal={modal} close={() => setModal(null)} />
    </AppContext.Provider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
