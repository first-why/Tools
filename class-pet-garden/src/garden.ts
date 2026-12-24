import { ADOPT, HATCH, EXP_LV, SPECIES, RULES, SHOP } from './catalog.js'

export type Kind = keyof typeof SPECIES
export type Student = {
  id: string
  name: string
  totalScore: number
  spendable: number
  pet: { speciesId: Kind | null; stageIndex: number; exp: number; level: number }
}
export type Rule = { id: string; label: string; pts: number }
export type Entry = { t: number; text: string }
export type Room = { id: string; name: string; students: Student[]; rules: Rule[]; logs: Entry[] }
export type Garden = { version: 4; rooms: Room[]; current: string }
export type Effect = 'eat' | 'evolve' | 'happy' | 'hatch'
export const storageKey = 'classPetGarden_v4'
export const previousKeys = ['classPetGarden_v3', 'classPetGarden_v2', 'classPetGarden_v1']

function id() {
  return 'g' + Array.from(crypto.getRandomValues(new Uint32Array(3)), (x) => x.toString(36)).join('')
}
function label(s: unknown, max = 32) {
  if (typeof s !== 'string' || !s.trim() || s.trim().length > max)
    throw Error('请填写 1 至 ' + max + ' 个字符的名称')
  return s.trim()
}
function value(v: unknown, cap = 1e9): number {
  if (!Number.isSafeInteger(v) || Number(v) < 0 || Number(v) > cap) throw Error('积分或成长数据无效')
  return Number(v)
}
export const defaults = (): Rule[] => RULES.map(({ id, label, pts }) => ({ id, label, pts }))
export function makeRoom(name = '我的班级'): Room {
  return { id: id(), name: label(name), students: [], rules: defaults(), logs: [] }
}
export function fresh(): Garden {
  const first = makeRoom()
  return { version: 4, current: first.id, rooms: [first] }
}
export function student(name: string): Student {
  return {
    id: id(),
    name: label(name),
    totalScore: 0,
    spendable: 0,
    pet: { speciesId: null, stageIndex: 0, exp: 0, level: 1 },
  }
}
export function log(room: Room, text: string) {
  room.logs = [{ t: Date.now(), text }, ...room.logs].slice(0, 300)
}
export function makeDemo(): Room {
  const room = makeRoom('示例班级')
  const demo: [string, number, number, Kind | null, number, number][] = [
    ['小溪', 85, 35, 'aqua', 1, 45],
    ['乐乐', 156, 46, 'leaf', 2, 22],
    ['小雨', 36, 26, 'star', 0, 25],
    ['安安', 22, 22, null, 0, 0],
    ['小林', 15, 15, null, 0, 0],
    ['小桃', 230, 90, 'flame', 3, 14],
    ['果果', 108, 63, 'volt', 1, 35],
    ['小满', 60, 35, 'leaf', 1, 30],
    ['米粒', 12, 12, null, 0, 0],
    ['小松', 125, 65, 'star', 2, 5],
    ['小宇', 35, 25, 'aqua', 0, 25],
    ['团团', 70, 30, 'flame', 1, 70],
  ]
  room.students = demo.map(([name, totalScore, spendable, speciesId, stageIndex, exp]) => ({
    ...student(name),
    totalScore,
    spendable,
    pet: { speciesId, stageIndex, exp, level: 1 + stageIndex },
  }))
  log(room, '已载入示例班级，可自由体验打分、领养和喂养。')
  return room
}
export function addRoom(garden: Garden, entry: Room) {
  const names = new Set(garden.rooms.map((r) => r.name))
  const base = entry.name
  for (let n = 2; names.has(entry.name); n++) entry.name = base.slice(0, 23) + ' (' + n + ')'
  entry.id = id()
  garden.rooms.push(entry)
  garden.current = entry.id
}
export function addNames(room: Room, text: string) {
  const names = text
    .split(/[\n,，、;\t；]+/u)
    .map((x) => x.trim())
    .filter(Boolean)
  if (!names.length) throw Error('请输入学生姓名或昵称')
  const seen = new Set(room.students.map((s) => s.name))
  const newStudents = []
  for (const name of names) {
    if (seen.has(name)) continue
    newStudents.push(student(name))
    seen.add(name)
  }
  if (!newStudents.length) throw Error('这些学生已在名单中，同名同学可以加上学号区分')
  room.students.push(...newStudents)
  const diff = names.length - newStudents.length
  const message =
    '新增 ' + newStudents.length + ' 名学生' + (diff ? '，已跳过 ' + diff + ' 个重名' : '')
  log(room, message)
  return message
}
export function ruleSet(rows: Rule[]) {
  if (!rows.length || rows.length > 20) throw Error('请保留 1 至 20 条规则')
  const seen = new Set<string>()
  return rows.map((r, i) => {
    const name = label(r.label, 12)
    if (seen.has(name)) throw Error('规则名称不可重复')
    seen.add(name)
    if (!Number.isInteger(r.pts) || !r.pts || Math.abs(r.pts) > 999)
      throw Error('分数需为 -999 至 999 之间的非零整数')
    return { id: 'r' + i, label: name, pts: r.pts }
  })
}
export const delta = (n: number) => (n > 0 ? '+' + n : String(n))
export function award(room: Room, selected: string[], rule: Rule) {
  const ids = new Set(selected)
  const subjects = room.students.filter((s) => ids.has(s.id))
  if (!subjects.length) throw Error('请先选择学生')
  const action = ruleSet([rule])[0]
  let changed = 0
  const details = subjects.map((s) => {
    const next = value(Math.max(0, s.totalScore + action.pts))
    const diff = next - s.totalScore
    if (diff) changed++
    s.totalScore = next
    s.spendable = value(Math.max(0, s.spendable + action.pts))
    return s.name + ' ' + delta(diff)
  })
  if (!changed) throw Error('积分已是 0，本次没有扣分')
  log(room, action.label + ' · ' + details.join('、'))
  return (subjects.length === 1 ? details[0] : changed + ' 人已更新') + ' · ' + action.label
}
export function adopt(room: Room, s: Student, kind: Kind) {
  if (!Object.hasOwn(SPECIES, kind)) throw Error('请重新选择宠物蛋')
  if (s.pet.speciesId) throw Error('已经领养过宠物了')
  if (s.totalScore < ADOPT) throw Error('达到 ' + ADOPT + ' 分才能领养')
  s.pet = { speciesId: kind, stageIndex: 0, exp: 0, level: 1 }
  log(room, s.name + ' 领养了' + SPECIES[kind].eggName)
}
export function petName(s: Student) {
  return s.pet.speciesId
    ? SPECIES[s.pet.speciesId].stages[s.pet.stageIndex]
    : s.totalScore >= ADOPT
      ? '可领养'
      : '还差 ' + (ADOPT - s.totalScore) + ' 分'
}
// Resolve all milestones before persistence. Animation callbacks never change data.
function increase(s: Student, amount: number): Effect {
  const p = s.pet,
    start = p.stageIndex
  p.exp += amount
  if (p.stageIndex === 0 && p.exp >= HATCH) {
    p.exp -= HATCH
    p.stageIndex = 1
    p.level++
  }
  if (p.stageIndex > 0 && p.exp >= EXP_LV) {
    const levels = Math.floor(p.exp / EXP_LV)
    p.level += levels
    p.stageIndex = Math.min(3, p.stageIndex + levels)
    p.exp %= EXP_LV
  }
  return p.stageIndex > start ? (start === 0 && p.stageIndex === 1 ? 'hatch' : 'evolve') : 'eat'
}
export function purchase(room: Room, s: Student, itemId: string) {
  const item = SHOP.find((item) => item.id === itemId)
  if (!item || !s.pet.speciesId) throw Error('请先领养宠物蛋')
  if (item.price > s.spendable) throw Error('可用积分不足')
  if (item.evolve && s.pet.stageIndex === 3) throw Error('已达到传说阶段，无需再使用水晶')
  const amount = item.evolve ? (s.pet.stageIndex === 0 ? HATCH - s.pet.exp : EXP_LV) : item.exp!
  s.spendable -= item.price
  const effect = increase(s, amount)
  const milestone = effect === 'hatch' ? '孵化成' : effect === 'evolve' ? '进化成' : ''
  log(
    room,
    s.name +
      ' 兑换了' +
      item.name +
      ' · 可用分 -' +
      item.price +
      (milestone ? ' · ' + milestone + petName(s) : ''),
  )
  return {
    effect,
    message: milestone ? '恭喜！' + milestone + petName(s) : item.name + ' · +' + amount + ' 经验',
  }
}
function parseStudent(v: Student, legacy: boolean): Student {
  const entry = student(v.name)
  const pet = v.pet as Student['pet'] & { unlockedType?: string }
  const map: Record<string, Kind> = { egg: 'flame', cat: 'leaf', dog: 'aqua', dragon: 'star' }
  entry.id = typeof v.id === 'string' && v.id.length > 0 && v.id.length <= 128 ? v.id : id()
  entry.totalScore = value(v.totalScore ?? (legacy ? 0 : null))
  entry.spendable = value(v.spendable ?? (legacy ? entry.totalScore : null))
  if (entry.spendable > entry.totalScore) throw Error('可用积分超过总分')
  if (!pet && !legacy) throw Error('缺少宠物信息')
  const kind = pet?.speciesId ?? (legacy && pet?.unlockedType ? map[pet.unlockedType] : null)
  if (kind != null) {
    if (!Object.hasOwn(SPECIES, kind)) throw Error('不支持该宠物种类')
    const stageIndex = value(pet.stageIndex ?? 0, 3)
    const level = Math.max(stageIndex + 1, value(pet.level ?? 1))
    entry.pet = { speciesId: kind, stageIndex, level, exp: 0 }
    const exp = value(pet.exp ?? 0)
    if (!legacy && exp >= (stageIndex === 0 ? HATCH : EXP_LV)) throw Error('成长阶段与经验不一致')
    increase(entry, exp)
  }
  return entry
}
export function parseGarden(text: string): Garden {
  const obj = JSON.parse(text.replace(/^\uFEFF/u, ''))
  const legacy = Array.isArray(obj?.students) && (!obj.version || [1, 2, 3].includes(obj.version))
  const raw = legacy ? [obj] : obj?.version === 4 ? obj.rooms : null
  if (!Array.isArray(raw) || !raw.length) throw Error('请选择课堂宠物园的 JSON 备份')
  const ids = new Set<string>()
  const rooms = raw.map((item: Room) => {
    const result = makeRoom(legacy ? '原班级' : label(item.name))
    if (!legacy) result.id = label(item.id, 128)
    if (ids.has(result.id) || !Array.isArray(item.students)) throw Error('班级数据无效')
    ids.add(result.id)
    if (!legacy) result.rules = ruleSet(item.rules)
    const seen = new Set<string>()
    result.students = item.students.map((s) => {
      const who = parseStudent(s, legacy)
      if (seen.has(who.id)) throw Error('有重复的学生编号')
      seen.add(who.id)
      return who
    })
    result.logs = Array.isArray(item.logs)
      ? item.logs.slice(0, 300).map((i) => ({
          t: value(i.t, 8640000000000000),
          text: label(i.text, 1000000),
        }))
      : []
    return result
  })
  return { version: 4, current: ids.has(obj.current) ? obj.current : rooms[0].id, rooms }
}
export function readLocal() {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) return { data: parseGarden(raw), raw, note: '' }
    for (const key of previousKeys) {
      const old = localStorage.getItem(key)
      if (old)
        return {
          data: parseGarden(old),
          raw: null,
          note: '已读取旧版数据。修改将另存到新版，原记录保留。',
        }
    }
    return { data: fresh(), raw: null, note: '' }
  } catch {
    return {
      data: fresh(),
      raw: undefined,
      note: '无法读取本机数据，当前处于临时模式。请导出备份后再关闭。',
    }
  }
}
export function ranking(room: Room) {
  return [...room.students].sort((a, b) => b.totalScore - a.totalScore)
}
export function csv(room: Room) {
  const rows = [['排名', '姓名', '累计积分', '可用积分', '宠物状态', '等级', '经验']]
  let rank = 0,
    previous = -1
  ranking(room).forEach((s, i) => {
    if (previous !== s.totalScore) rank = i + 1
    previous = s.totalScore
    rows.push([
      String(rank),
      s.name,
      String(s.totalScore),
      String(s.spendable),
      petName(s),
      s.pet.speciesId ? String(s.pet.level) : '',
      String(s.pet.exp),
    ])
  })
  return (
    '\uFEFF' +
    rows
      .map((r) =>
        r
          .map((v) => '"' + (/^[=+\-@\t\r]/u.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"')
          .join(','),
      )
      .join('\r\n')
  )
}
