export type Fields = { title: string; body: string; category: string; tags: string[] }
export type Card = Fields & {
  id: string
  star: boolean
  updated: number
  deleted: number
  used: number
  copies: number
}
export type Library = { version: 1; categories: string[]; cards: Card[] }
export type Variable = { name: string; example: string }
const token = /\{\{\s*([^{}\n|]{1,64}?)(?:\|([^{}]*))?\s*\}\}/gu

export function variables(body: string) {
  const unique = new Map<string, Variable>()
  for (const m of body.matchAll(token)) {
    const name = m[1].trim()
    if (name && !unique.has(name)) unique.set(name, { name, example: (m[2] || '').trim() })
  }
  return [...unique.values()]
}
// Check the expanded size first. A short placeholder can appear thousands
// of times in a pasted template, multiplying a single large variable value.
export function expandedLength(body: string, values: Record<string, string>) {
  let length = body.length
  const replacements = new Map<string, number>()
  for (const match of body.matchAll(token)) {
    const key = match[1].trim()
    if (!replacements.has(key))
      replacements.set(key, Object.hasOwn(values, key) && values[key].trim() ? values[key].length : 0)
    const n = replacements.get(key)
    if (n) length += n - match[0].length
  }
  return length
}
export function render(body: string, values: Record<string, string>) {
  return body.replace(token, (match, n: string) => {
    const key = n.trim()
    return Object.hasOwn(values, key) && values[key].trim() ? values[key] : match
  })
}
export function splitTags(s: string) {
  return [...new Set(s.split(/[,，、\s#]+/gu).filter(Boolean))].slice(0, 12)
}
export function moveCategory(lib: Library, from: string, to: string, remove = false): Library {
  if (!lib.categories.includes(from) || !to.trim()) throw Error('请选择有效分类')
  if (remove && !lib.categories.includes(to)) throw Error('请先选择迁移目标')
  if (!remove && to !== from && lib.categories.includes(to)) throw Error('分类已存在')
  return {
    ...lib,
    categories: remove
      ? lib.categories.filter((n) => n !== from)
      : lib.categories.map((n) => (n === from ? to : n)),
    cards: lib.cards.map((c) => (c.category === from ? { ...c, category: to } : c)),
  }
}
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (i) => i.toString(36)).join('-')
}
export function newCard(fields: Fields): Card {
  return { ...fields, id: newId(), star: false, updated: Date.now(), used: 0, deleted: 0, copies: 0 }
}
const text = (v: unknown, max: number) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw Error('备份中的字段为空或过长')
  return v.trim()
}
function number(v: unknown) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v < 8640000000000000 ? v : 0
}
export function readLibrary(input: string): Library {
  const data = JSON.parse(input)
  if (
    !data ||
    data.version !== 1 ||
    !Array.isArray(data.cards) ||
    !Array.isArray(data.categories) ||
    !data.categories.length
  )
    throw Error('请选择 PromptBox 导出的 JSON 文件')
  const categories = [...new Set<string>(data.categories.map((item: unknown) => text(item, 32)))]
  const seen = new Set()
  const cards = data.cards.map((c: Card) => {
    const id = text(c.id, 150)
    const category = text(c.category, 32)
    if (seen.has(id) || !Array.isArray(c.tags) || !categories.includes(category))
      throw Error('备份数据的 ID 或分类无效')
    seen.add(id)
    return {
      id,
      title: text(c.title, 100),
      body: text(c.body, 80000),
      category,
      tags: c.tags.map((v) => text(v, 128)).slice(0, 12),
      star: c.star === true,
      updated: number(c.updated),
      deleted: number(c.deleted),
      used: number(c.used),
      copies: number(c.copies),
    }
  })
  return { version: 1, categories, cards }
}
// Preserve local changes on conflict. Identical imports must not accumulate duplicates.
export function mergeLibrary(local: Library, incoming: Library): Library {
  const key = (c: Card) => JSON.stringify([c.title, c.body, c.category, c.tags, !!c.deleted])
  const cards = local.cards.slice()
  const seen = new Set(cards.map(key)),
    ids = new Set(cards.map((c) => c.id))
  for (const card of incoming.cards) {
    if (seen.has(key(card))) continue
    const copy = { ...card, id: ids.has(card.id) ? newId() : card.id }
    seen.add(key(card))
    ids.add(copy.id)
    cards.push(copy)
  }
  return { version: 1, cards, categories: [...new Set([...local.categories, ...incoming.categories])] }
}
