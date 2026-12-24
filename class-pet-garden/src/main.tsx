import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  PawPrint,
  GraduationCap,
  Trophy,
  History,
  Archive,
  Settings2,
  Plus,
  Search,
  Check,
  X,
  Download,
  Upload,
  Undo2,
  UsersRound,
  Star,
  Leaf,
  Gift,
  Dices,
  Trash2,
  PencilLine,
  ChevronRight,
  CheckCheck,
  ShieldCheck,
  SlidersHorizontal,
  MessageCircle,
  Lightbulb,
  Handshake,
  BookOpen,
  Clock,
  Volume2,
  Smile,
  Sparkles,
  CheckCircle2,
  Egg,
} from 'lucide-react'
import {
  type Garden,
  type Room,
  type Kind,
  type Student,
  type Rule,
  addRoom,
  makeRoom,
  makeDemo,
  readLocal,
  parseGarden,
  storageKey,
  log,
  defaults,
  ruleSet,
  addNames,
  adopt,
  petName,
  award,
  purchase,
  ranking,
  csv,
  delta,
} from './garden.ts'
import { ADOPT, HATCH, EXP_LV, SPECIES, SHOP, STAGES } from './catalog.js'
import { Scene, Avatar } from './Pet.tsx'
import './style.css'

const views = ['课堂打分', '宠物乐园', '排行榜', '成长记录']
const navIcons = [GraduationCap, PawPrint, Trophy, History]
const symbols = [MessageCircle, CheckCircle2, Handshake, BookOpen, Smile, Lightbulb, Clock, Volume2]
const kinds = Object.keys(SPECIES) as Kind[]
const origin = readLocal()
function saveFile(name: string, data: string, mime: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([data], { type: mime + ';charset=utf-8' }))
  link.download = name
  link.href = url
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 15000)
}
function Pop({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const element = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    element.current?.showModal()
  }, [])
  return (
    <dialog ref={element} aria-label={title} onCancel={close}>
      <div className="dialogTop row">
        <h2>{title}</h2>
        <button className="icon" aria-label="关闭" onClick={close}>
          <X />
        </button>
      </div>
      <div className="modal">{children}</div>
    </dialog>
  )
}
function ClassRules({ rules, save }: { rules: Rule[]; save: (rows: Rule[]) => void }) {
  const [rows, set] = useState(rules)
  function update(i: number, value: Partial<Rule>) {
    set((prev) => prev.map((r, n) => (i === n ? { ...r, ...value } : r)))
  }
  return (
    <>
      <p>正数用于奖励，负数用于提醒。修改不会影响以前的打分。</p>
      <div className="editrules">
        {rows.map((r, i) => (
          <div key={i} className="line">
            <input
              value={r.label}
              aria-label={'规则 ' + (i + 1)}
              maxLength={12}
              placeholder="规则名称"
              onChange={(e) => update(i, { label: e.target.value })}
            />
            <input
              type="number"
              min={-999}
              max={999}
              aria-label={'分值 ' + (i + 1)}
              value={Number.isNaN(r.pts) ? '' : r.pts}
              onChange={(e) => update(i, { pts: e.target.valueAsNumber })}
            />
            <button
              className="icon"
              aria-label={'移除规则 ' + (i + 1)}
              disabled={rows.length <= 1}
              onClick={() => set(rows.filter((_, k) => k !== i))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      <div className="line">
        <button
          className="text"
          disabled={rows.length >= 20}
          onClick={() => set([...rows, { id: '', label: '', pts: 5 }])}
        >
          <Plus />
          添加规则
        </button>
        <button className="text muted" onClick={() => set(defaults())}>
          恢复默认
        </button>
      </div>
      <button className="primary" onClick={() => save(rows)}>
        保存规则
      </button>
    </>
  )
}
function PreviewPets() {
  return (
    <div className="welcomeArt" aria-hidden="true">
      <span className="p1">
        <Avatar kind="star" dim={99} />
      </span>
      <span className="p2">
        <Avatar kind="leaf" dim={123} />
      </span>
      <span className="p3">
        <Avatar kind="flame" dim={101} />
      </span>
      <Sparkles className="spark" />
      <Star className="spark second" />
    </div>
  )
}
function Stamp({ s }: { s: Student }) {
  return (
    <div className={'pic ' + (s.pet.speciesId || 'none')}>
      <Avatar kind={s.pet.speciesId} egg={s.pet.stageIndex === 0} />
    </div>
  )
}
function dateString(t: number) {
  return new Date(t).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}
function StageInfo({ s }: { s: Student }) {
  const p = s.pet
  const cap = p.stageIndex ? EXP_LV : HATCH
  return (
    <div className="stageInfo">
      <div className="row">
        <h2>
          {petName(s)} <small>Lv.{p.level}</small>
        </h2>
        <span className="badge">{STAGES[p.stageIndex]}</span>
      </div>
      <progress max={cap} value={p.exp} aria-label="成长进度" />
      <p className="row">
        <span>
          {p.stageIndex ? '成长经验' : '孵化进度'} {p.exp} / {cap}
        </span>
        <span>
          再获 {cap - p.exp} 经验{p.stageIndex === 0 ? '孵化' : p.stageIndex === 3 ? '升级' : '进化'}
        </span>
      </p>
    </div>
  )
}
type Popup = 'classes' | 'rules' | 'new' | 'edit' | 'backup' | 'wipe' | 'remove' | 'import'
function App() {
  const [garden, setGarden] = useState(origin.data)
  const [warning, warn] = useState(origin.note)
  const last = useRef(origin.raw)
  const [view, viewAs] = useState(0)
  const [marks, pick] = useState<string[]>([])
  const [multi, toggle] = useState(false)
  const [keyword, search] = useState('')
  const called = useRef(new Set<string>())
  const [active, choose] = useState('')
  const [editId, editing] = useState('')
  const [input, type] = useState('')
  const [pending, preview] = useState<Garden>()
  const [popup, modal] = useState<Popup>()
  const [effect, motion] = useState('')
  const [toast, flash] = useState('')
  const [error, fail] = useState('')
  const [old, history] = useState<{ label: string; data: Garden }[]>([])
  const file = useRef<HTMLInputElement>(null)
  const timer = useRef(0)
  const room = garden.rooms.find((r) => r.id === garden.current)!
  const all = room.students
  const visible = all.filter((s) => s.name.toLowerCase().includes(keyword.toLowerCase().trim()))
  const selected = all.filter((s) => marks.includes(s.id))
  const who = all.find((s) => s.id === active) || selected[0] || all[0]
  const edited = all.find((s) => s.id === editId)
  const top = ranking(room)
  const average = all.length ? Math.round(all.reduce((n, s) => n + s.totalScore, 0) / all.length) : 0
  const hidden = selected.filter((s) => !visible.includes(s)).length
  function close() {
    modal(undefined)
    fail('')
    type('')
    preview(undefined)
  }
  function open(p: Popup, v = '') {
    fail('')
    type(v)
    modal(p)
  }
  function notify(text: string) {
    flash(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => flash(''), 3050)
  }
  function resetSelection() {
    called.current.clear()
    pick([])
    choose('')
    search('')
    toggle(false)
    motion('')
  }
  function changePage(index: number) {
    if (index === 1 && selected.length === 1) choose(selected[0].id)
    viewAs(index)
    motion('')
  }
  function persist(data: Garden) {
    setGarden(data)
    if (last.current === undefined) return
    try {
      if (localStorage.getItem(storageKey) !== last.current) {
        warn('另一页面已更改数据，本页暂未保存。请先导出本页备份，再刷新核对。')
        return
      }
      const raw = JSON.stringify(data)
      localStorage.setItem(storageKey, raw)
      last.current = raw
      warn('')
    } catch {
      warn('无法保存到浏览器，请导出 JSON 备份后再离开。')
    }
  }
  function update(title: string, fn: (draft: Room, allRooms: Garden) => void | string) {
    try {
      const copy = structuredClone(garden)
      const message = fn(
        copy.rooms.find((r) => r.id === garden.current)!,
        copy,
      )
      history([{ label: title, data: garden }, ...old].slice(0, 20))
      persist(copy)
      if (copy.current !== garden.current) {
        resetSelection()
        viewAs(0)
      }
      notify(message || title)
      close()
      return true
    } catch (e) {
      const note = e instanceof Error ? e.message : '操作未完成'
      if (popup) fail(note)
      else notify(note)
      return false
    }
  }
  function undo() {
    if (!old.length) return
    const latest = old[0]
    persist(latest.data)
    history(old.slice(1))
    if (latest.data.current !== garden.current) {
      resetSelection()
      viewAs(0)
    } else {
      const ids = new Set(
        latest.data.rooms.find((r) => r.id === latest.data.current)?.students.map((s) => s.id),
      )
      pick(marks.filter((i) => ids.has(i)))
      motion('')
    }
    notify('已撤销「' + latest.label + '」')
  }
  function changeRoom(id: string) {
    if (id !== room.id) {
      persist({ ...garden, current: id })
      resetSelection()
      history([])
      viewAs(0)
    }
    close()
  }
  function demo() {
    update('载入示例班级', (_, g) => {
      addRoom(g, makeDemo())
    })
  }
  function select(s: Student) {
    if (multi) pick(marks.includes(s.id) ? marks.filter((i) => i !== s.id) : [...marks, s.id])
    else pick(marks[0] === s.id ? [] : [s.id])
    choose(s.id)
  }
  function filterStudents(value: string) {
    search(value)
    const query = value.trim().toLowerCase()
    if (!multi && selected.length && !selected[0].name.toLowerCase().includes(query)) pick([])
  }
  function randomStudent() {
    const remaining = visible.filter((s) => !called.current.has(s.id))
    if (!remaining.length) for (const s of visible) called.current.delete(s.id)
    const pool = remaining.length ? remaining : visible
    if (!pool.length) return
    const s = pool[Math.floor(Math.random() * pool.length)]
    called.current.add(s.id)
    pick([s.id])
    choose(s.id)
    const left = pool.length - 1
    notify('这次请 ' + s.name + ' 发言 · ' + (left ? '本轮还有 ' + left + ' 人' : '本轮已点完'))
  }
  function score(rule: Rule) {
    if (!selected.length) return
    if (
      multi &&
      selected.length > 1 &&
      rule.pts < 0 &&
      !window.confirm('为所选 ' + selected.length + ' 人每人扣 ' + -rule.pts + ' 分？')
    )
      return
    update(rule.label, (r) => award(r, marks, rule))
  }
  function learn(s: Student) {
    choose(s.id)
    pick([s.id])
    viewAs(1)
    motion('happy:' + Date.now())
  }
  function buy(itemId: string) {
    update('道具兑换', (r) => {
      const effect = purchase(
        r,
        r.students.find((s) => s.id === who.id)!,
        itemId,
      )
      motion(effect.effect + ':' + Date.now())
      return effect.message
    })
  }
  function unlock(kind: Kind) {
    update('领养宠物蛋', (r) => {
      adopt(
        r,
        r.students.find((s) => s.id === who.id)!,
        kind,
      )
      motion('happy:' + Date.now())
      return '领养成功，去商店看看吧！'
    })
  }
  function download() {
    saveFile(
      '课堂宠物园-' + new Date().toISOString().slice(0, 10) + '.json',
      JSON.stringify(garden, null, 2),
      'application/json',
    )
  }
  const rosterControls = (
    <div className="line tools">
      <button onClick={() => open('new')} className="primary">
        <Plus />
        添加学生
      </button>
      <button
        className="btn"
        onClick={() => {
          toggle(!multi)
          pick([])
        }}
        disabled={!all.length}
      >
        <CheckCheck />
        {multi ? '退出多选' : '批量打分'}
      </button>
    </div>
  )
  const empty = (
    <div className="welcome">
      <PreviewPets />
      <h2>欢迎来到课堂宠物园</h2>
      <p>
        添加学生，记录每次课堂表现。
        <br />
        攒够 {ADOPT} 分，就可以领养一只专属宠物。
      </p>
      <div className="line">
        <button className="primary" onClick={() => open('new')}>
          <Plus />
          录入名单
        </button>
        <button className="btn" onClick={demo}>
          试用示例班级
        </button>
      </div>
    </div>
  )
  const leader = all.length ? top.filter((s) => s.totalScore === top[0].totalScore) : []
  return (
    <>
      <header>
        <div className="container bar">
          <div className="brand">
            <span>
              <PawPrint />
            </span>
            课堂宠物园
          </div>
          <nav>
            {views.map((label, i) => {
              const I = navIcons[i]
              return (
                <button
                  key={label}
                  className={view === i ? 'current' : ''}
                  onClick={() => changePage(i)}
                  aria-current={view === i ? 'page' : undefined}
                >
                  <I />
                  {label}
                </button>
              )
            })}
          </nav>
          <button className="btn" onClick={() => open('backup')}>
            <Archive />
            数据备份
          </button>
        </div>
      </header>
      <main className="container">
        {warning && (
          <div role="alert" className="warning">
            {warning}
            <button className="text" onClick={download}>
              导出备份
            </button>
          </div>
        )}
        <div className="row classHead">
          <button
            className="className"
            title="管理或切换班级"
            onClick={() => open('classes', room.name)}
          >
            <h1>{room.name}</h1>
            <Settings2 />
          </button>
          <div className="line">
            <small className="local">
              <ShieldCheck />
              {warning ? '请查看提示' : '保存在本机'}
            </small>
            <button
              className="btn"
              disabled={!old.length}
              onClick={undo}
              title={old.length ? '撤销' + old[0].label : '暂无可撤销的操作'}
            >
              <Undo2 />
              撤销
            </button>
          </div>
        </div>
        {view === 0 && (
          <>
            <div className="metrics">
              <div>
                <span className="metricIcon">
                  <UsersRound />
                </span>
                <div>
                  <small>班级人数</small>
                  <strong>
                    {all.length} <em>人</em>
                  </strong>
                </div>
              </div>
              <div>
                <span className="metricIcon">
                  <Star />
                </span>
                <div>
                  <small>平均积分</small>
                  <strong>
                    {average} <em>分</em>
                  </strong>
                </div>
              </div>
              <div>
                <span className="metricIcon">
                  <Leaf />
                </span>
                <div>
                  <small>已领养宠物</small>
                  <strong>
                    {all.filter((s) => s.pet.speciesId).length} <em>只</em>
                  </strong>
                </div>
              </div>
              <div>
                <span className="metricIcon">
                  <Trophy />
                </span>
                <div>
                  <small>最高积分</small>
                  <strong>
                    {top[0]?.totalScore || 0}{' '}
                    <em>{leader.length > 1 ? leader.length + ' 人并列' : leader[0]?.name}</em>
                  </strong>
                </div>
              </div>
            </div>
            <div className="workspace">
              <section className="panel roster">
                <div className="row panelTop">
                  <h2>
                    班级成员 <small>{all.length}</small>
                  </h2>
                  {rosterControls}
                </div>
                {all.length ? (
                  <>
                    <div className="row filters">
                      <label className="search">
                        <Search />
                        <input
                          type="search"
                          value={keyword}
                          onChange={(e) => filterStudents(e.target.value)}
                          placeholder="搜索学生姓名"
                          aria-label="搜索学生姓名"
                        />
                      </label>
                      {multi ? (
                        <button className="text" onClick={() => pick(visible.map((s) => s.id))}>
                          <CheckCheck />
                          {keyword ? '只选结果' : '全选'}
                        </button>
                      ) : (
                        <button
                          className="text"
                          disabled={!visible.length}
                          title="对当前搜索结果点名，本轮不重复"
                          onClick={randomStudent}
                        >
                          <Dices />
                          随机点名
                        </button>
                      )}
                    </div>
                    {multi && (
                      <div className="multi row">
                        已选 {selected.length} 人 {hidden > 0 ? ' · 含筛选外 ' + hidden + ' 人' : ''}
                        <button className="text" onClick={() => pick([])}>
                          取消全选
                        </button>
                      </div>
                    )}
                    <div className="tiles">
                      {visible.map((s) => (
                        <button
                          key={s.id}
                          className={'tile ' + (marks.includes(s.id) ? 'chosen' : '')}
                          aria-pressed={marks.includes(s.id)}
                          onClick={() => select(s)}
                        >
                          <Stamp s={s} />
                          <span className="tileBody">
                            <strong>{s.name}</strong>
                            <span>
                              <Star />
                              {s.totalScore}
                            </span>
                          </span>
                          {marks.includes(s.id) && (
                            <i>
                              <Check />
                            </i>
                          )}
                        </button>
                      ))}
                    </div>
                    {!visible.length && <p className="noResult">没找到这位同学，换个关键词试试。</p>}
                  </>
                ) : (
                  empty
                )}
              </section>
              {selected.length > 0 && (
                <button
                  className="primary jump"
                  onClick={() => document.querySelector('.scores')?.scrollIntoView({ block: 'center' })}
                >
                  为 {selected.length} 人打分
                  <ChevronRight />
                </button>
              )}
              <aside>
                <section className="panel scores">
                  <div className="row panelTop">
                    <h2>表现打分</h2>
                    <button className="text muted" onClick={() => open('rules')}>
                      <SlidersHorizontal />
                      编辑规则
                    </button>
                  </div>
                  {selected.length === 1 ? (
                    <div className="target">
                      <Stamp s={selected[0]} />
                      <div>
                        <b>{selected[0].name}</b>
                        <small>
                          {petName(selected[0])} · {selected[0].spendable} 可用分
                        </small>
                      </div>
                      <button
                        className="icon"
                        aria-label="编辑学生"
                        onClick={() => {
                          editing(selected[0].id)
                          open('edit', selected[0].name)
                        }}
                      >
                        <PencilLine />
                      </button>
                      <button className="icon" aria-label="查看宠物" onClick={() => learn(selected[0])}>
                        <PawPrint />
                      </button>
                    </div>
                  ) : (
                    <div className="target emptyTarget">
                      <GraduationCap />
                      <span>
                        {selected.length
                          ? '为 ' +
                            selected.length +
                            ' 人打分' +
                            (hidden ? '（含筛选外 ' + hidden + ' 人）' : '')
                          : '请先选择要打分的学生'}
                      </span>
                    </div>
                  )}
                  <div className="rules">
                    {room.rules.map((rule, i) => {
                      const Icon = symbols[i] || Star
                      return (
                        <button
                          key={rule.id}
                          className={rule.pts < 0 ? 'negative' : ''}
                          disabled={!selected.length}
                          onClick={() => score(rule)}
                        >
                          <Icon />
                          <span>{rule.label}</span>
                          <b>{delta(rule.pts)}</b>
                        </button>
                      )
                    })}
                  </div>
                </section>
                <section className="panel latest">
                  <div className="row panelTop">
                    <h2>最近动态</h2>
                    <button className="text muted" onClick={() => viewAs(3)}>
                      全部
                      <ChevronRight />
                    </button>
                  </div>
                  {!room.logs.length ? (
                    <p>打分和宠物成长记录会出现在这里。</p>
                  ) : (
                    room.logs.slice(0, 3).map((l, i) => (
                      <div key={i} className="logRow">
                        <small>{dateString(l.t).slice(-5)}</small>
                        <span>{l.text}</span>
                      </div>
                    ))
                  )}
                </section>
              </aside>
            </div>
          </>
        )}

        {view === 1 &&
          (who ? (
            <>
              <section className="panel picker row">
                <div className="line">
                  <Stamp s={who} />
                  <select
                    aria-label="选择学生"
                    value={who.id}
                    onChange={(e) => {
                      choose(e.target.value)
                      pick([e.target.value])
                      motion('')
                    }}
                  >
                    {all.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="line">
                  <span className="badge">
                    <Star />
                    {who.spendable} 可用分
                  </span>
                  <small>累计 {who.totalScore} 分</small>
                </div>
              </section>
              {who.pet.speciesId ? (
                <div className="nursery">
                  <section className="panel playground">
                    <Scene who={who} effect={effect} />
                    <StageInfo s={who} />
                  </section>
                  <section className="panel store">
                    <div className="row panelTop">
                      <h2>
                        <Gift />
                        宠物商店
                      </h2>
                      <span className="badge">
                        <Star />
                        {who.spendable} 分
                      </span>
                    </div>
                    <p>使用可用积分兑换，累计积分不变。</p>
                    <div className="shop">
                      {SHOP.map((item) => {
                        const max = item.evolve && who.pet.stageIndex === 3
                        return (
                          <button
                            key={item.id}
                            disabled={!!max || who.spendable < item.price}
                            onClick={() => buy(item.id)}
                          >
                            <span className="shopIcon">{item.icon}</span>
                            <b>{item.name}</b>
                            <small>{max ? '已是传说阶段' : item.desc}</small>
                            <span className="price">
                              <Star />
                              {item.price} 分
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                </div>
              ) : (
                <section className="panel adoption">
                  <h2>
                    {who.totalScore >= ADOPT
                      ? '挑一枚专属宠物蛋'
                      : '再得 ' + (ADOPT - who.totalScore) + ' 分就能领养啦'}
                  </h2>
                  <p>
                    累计 {ADOPT} 分解锁领养，无需消耗积分。领养后使用道具获得 {HATCH} 点经验即可孵化。
                  </p>
                  <div className="kinds">
                    {kinds.map((k) => (
                      <div className={'kind ' + k} key={k}>
                        <Avatar kind={k} dim={104} />
                        <b>{SPECIES[k].petName}</b>
                        <small>{SPECIES[k].desc}</small>
                        <button
                          className="btn"
                          onClick={() => unlock(k)}
                          disabled={who.totalScore < ADOPT}
                        >
                          <Egg />
                          领养{SPECIES[k].eggName}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <section className="panel">{empty}</section>
          ))}
        {view === 2 && (
          <section className="panel board">
            <div className="row panelTop">
              <h2>班级排行榜</h2>
              <button
                className="btn"
                disabled={!all.length}
                onClick={() => saveFile('班级积分.csv', csv(room), 'text/csv')}
              >
                <Download />
                导出 CSV
              </button>
            </div>
            {!all.length ? (
              empty
            ) : (
              <>
                <p>按累计积分排名，同分并列。兑换道具不影响排名。</p>
                <div className="boardHead">
                  <span>排名</span>
                  <span>学生</span>
                  <span>宠物</span>
                  <span>可用分</span>
                  <span>累计分</span>
                </div>
                {top.map((s) => {
                  const pos = top.findIndex((x) => x.totalScore === s.totalScore) + 1
                  return (
                    <button key={s.id} className="boardRow" onClick={() => learn(s)}>
                      <strong className={'num n' + pos}>{pos}</strong>
                      <span className="line">
                        <Stamp s={s} />
                        <b>{s.name}</b>
                      </span>
                      <span>{petName(s)}</span>
                      <span>{s.spendable}</span>
                      <b>{s.totalScore}</b>
                    </button>
                  )
                })}
              </>
            )}
          </section>
        )}
        {view === 3 && (
          <section className="panel log">
            <div className="row panelTop">
              <h2>成长记录</h2>
              <small>仅保留最近 300 条</small>
            </div>
            {!room.logs.length ? (
              <p>还没有记录，从第一次打分开始吧。</p>
            ) : (
              room.logs.map((l, i) => (
                <div className="logRow" key={i}>
                  <small>{dateString(l.t)}</small>
                  <span>{l.text}</span>
                </div>
              ))
            )}
          </section>
        )}
        <footer>课堂宠物园 4.0　·　姓名和积分保存在当前浏览器，换设备前请导出备份。</footer>
      </main>
      {popup && (
        <Pop
          title={
            {
              classes: '班级管理',
              rules: '编辑打分规则',
              new: '添加学生',
              edit: '编辑学生',
              backup: '数据备份',
              wipe: '清空名单',
              remove: '移除班级',
              import: '导入备份',
            }[popup]
          }
          close={close}
        >
          {popup === 'classes' && (
            <>
              <div className="classList">
                {garden.rooms.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => changeRoom(r.id)}
                    className={room === r ? 'active' : ''}
                  >
                    <GraduationCap />
                    <span>{r.name}</span>
                    <small>{r.students.length} 人</small>
                    {room === r && <Check />}
                  </button>
                ))}
              </div>
              <label>
                班级名称
                <input
                  maxLength={32}
                  value={input}
                  onChange={(e) => type(e.target.value)}
                  placeholder="输入新班级名称"
                />
              </label>
              <div className="line">
                <button
                  className="btn"
                  disabled={!input.trim() || input.trim() === room.name}
                  onClick={() =>
                    update('修改班名', (r, g) => {
                      if (g.rooms.some((other) => other.name === input.trim()))
                        throw Error('班级名称已存在')
                      r.name = input.trim()
                    })
                  }
                >
                  重命名当前班级
                </button>
                <button
                  className="primary"
                  disabled={!input.trim() || input.trim() === room.name}
                  onClick={() =>
                    update('创建班级', (_, g) => {
                      if (g.rooms.some((other) => other.name === input.trim()))
                        throw Error('班级名称已存在')
                      addRoom(g, makeRoom(input))
                    })
                  }
                >
                  <Plus />
                  新建班级
                </button>
              </div>
              <button className="btn" onClick={demo}>
                <Sparkles />
                添加独立示例班级
              </button>
              <div className="line">
                <button className="text danger" disabled={!all.length} onClick={() => open('wipe')}>
                  清空当前名单
                </button>
                <button
                  className="text danger"
                  disabled={garden.rooms.length === 1}
                  onClick={() => open('remove')}
                >
                  移除当前班级
                </button>
              </div>
              <small>切换班级后会重置本页撤销历史。每个班级的名单、积分、宠物和规则独立保存。</small>
            </>
          )}
          {popup === 'rules' && (
            <ClassRules
              rules={room.rules}
              save={(rows) =>
                update('更新打分规则', (r) => {
                  r.rules = ruleSet(rows)
                  log(r, '教师更新了打分规则')
                })
              }
            />
          )}
          {popup === 'new' && (
            <>
              <label>
                姓名或昵称
                <textarea
                  autoFocus
                  rows={6}
                  value={input}
                  placeholder={'每行一人，支持从表格粘贴\n小溪\n小松\n小满'}
                  onChange={(e) => type(e.target.value)}
                />
              </label>
              <p>可用换行、逗号或顿号分隔。重复姓名会自动跳过，同名同学可加上学号。</p>
              <button
                className="primary"
                disabled={!input.trim()}
                onClick={() => {
                  if (update('添加学生', (r) => addNames(r, input))) {
                    search('')
                    viewAs(0)
                  }
                }}
              >
                <Plus />
                加入「{room.name}」
              </button>
            </>
          )}
          {popup === 'edit' && edited && (
            <>
              <label>
                姓名或昵称
                <input autoFocus maxLength={32} value={input} onChange={(e) => type(e.target.value)} />
              </label>
              <div className="row">
                <button
                  className="text danger"
                  onClick={() => {
                    if (!confirm('移除「' + edited.name + '」及其积分和宠物？')) return
                    if (
                      update('移除学生', (r) => {
                        r.students = r.students.filter((s) => s.id !== edited.id)
                        log(r, '移除了 ' + edited.name)
                      })
                    )
                      resetSelection()
                  }}
                >
                  <Trash2 />
                  移除学生
                </button>
                <button
                  className="primary"
                  disabled={!input.trim() || edited.name === input.trim()}
                  onClick={() =>
                    update('修改姓名', (r) => {
                      const who = r.students.find((s) => s.id === editId)!
                      if (r.students.some((s) => s.name === input.trim()))
                        throw Error('姓名重复，请加学号区分')
                      log(r, who.name + ' 改名为 ' + input.trim())
                      who.name = input.trim()
                    })
                  }
                >
                  保存姓名
                </button>
              </div>
            </>
          )}
          {popup === 'backup' && (
            <>
              <p>
                完整 JSON
                备份包含所有班级、名单、规则、打分记录和宠物进度。备份文件是明文，请由老师妥善保管。
              </p>
              <button className="primary" onClick={download}>
                <Download />
                导出全部班级 JSON
              </button>
              <button className="btn" onClick={() => file.current?.click()}>
                <Upload />
                导入 JSON 备份
              </button>
              <button
                className="btn"
                disabled={!all.length}
                onClick={() => saveFile('班级积分.csv', csv(room), 'text/csv')}
              >
                <Download />
                导出本班积分 CSV
              </button>
              <small>
                支持新版备份和旧版班级
                JSON。导入会创建独立班级，保留现有数据。清除浏览器数据或切换打开方式前请先备份。
              </small>
              <button
                className="text"
                onClick={() =>
                  saveFile(
                    '第三方许可.txt',
                    (document.getElementById('licenses') as HTMLTemplateElement).content.textContent ||
                      '',
                    'text/plain',
                  )
                }
              >
                查看第三方许可
              </button>
            </>
          )}
          {(popup === 'wipe' || popup === 'remove') && (
            <>
              <p>
                将移除「{room.name}」的 {all.length}{' '}
                名学生、积分、成长记录与宠物。请先确认已经导出备份。
              </p>
              <button className="btn" onClick={download}>
                先导出全部班级备份
              </button>
              <label>
                输入当前班名「{room.name}」确认
                <input value={input} onChange={(e) => type(e.target.value)} />
              </label>
              <button
                className="btn danger"
                disabled={input !== room.name}
                onClick={() => {
                  if (
                    update(popup === 'wipe' ? '清空名单' : '移除班级', (r, g) => {
                      if (popup === 'wipe') {
                        r.students = []
                        r.logs = []
                      } else {
                        g.rooms = g.rooms.filter((it) => it !== r)
                        g.current = g.rooms[0].id
                      }
                    })
                  )
                    resetSelection()
                }}
              >
                确认{popup === 'wipe' ? '清空名单' : '移除班级'}
              </button>
            </>
          )}
          {popup === 'import' && pending && (
            <>
              <p>
                将导入 {pending.rooms.length} 个班级，共{' '}
                {pending.rooms.reduce((sum, r) => sum + r.students.length, 0)}{' '}
                名学生。遇到同名班级会自动添加编号，现有班级不会被覆盖。
              </p>
              <button
                className="primary"
                onClick={() =>
                  update('导入备份', (_, g) => {
                    let next = g.current
                    for (const data of pending.rooms) {
                      const copy = structuredClone(data)
                      addRoom(g, copy)
                      if (data.id === pending.current) next = copy.id
                    }
                    g.current = next
                  })
                }
              >
                确认导入
              </button>
            </>
          )}
          {error && (
            <div className="warning" role="alert">
              {error}
            </div>
          )}
        </Pop>
      )}
      <input
        hidden
        type="file"
        ref={file}
        accept=".json,application/json"
        onChange={async (e) => {
          const f = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (!f) return
          try {
            if (f.size > 32 * 1024 * 1024) throw Error()
            const data = parseGarden(await f.text())
            preview(data)
            open('import')
          } catch {
            fail('无法读取，请使用 32 MB 以内的课堂宠物园 JSON 备份。')
          }
        }}
      />
      {toast && !popup && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
