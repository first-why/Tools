import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mergeLibrary,
  moveCategory,
  variables,
  render,
  expandedLength,
  readLibrary,
  splitTags,
} from '../src/library.ts'
import { seed } from '../src/examples.ts'

test('12 editable templates and valid backup schema', () => {
  assert.equal(seed.cards.length, 12)
  assert.deepEqual(readLibrary(JSON.stringify(seed)), seed)
  assert.deepEqual(splitTags('AI,测试，AI #开发'), ['AI', '测试', '开发'])
})
test('variables are unique, defaults respect the first declaration and substitutions are literal', () => {
  const input = '{{主题|开发}} {{ 主题 }} {{toString}} {{__proto__}}'
  assert.deepEqual(
    variables(input).map((v) => v.name),
    ['主题', 'toString', '__proto__'],
  )
  assert.equal(variables(input)[0].example, '开发')
  assert.equal(
    render(input, { 主题: '$& {{递归}}' }),
    '$& {{递归}} $& {{递归}} {{toString}} {{__proto__}}',
  )
})
test('measure expanded text without allocating the full string', () => {
  const one = '{{x}} {{ y }} {{x}}'
  const values = { x: 'hello' }
  assert.equal(expandedLength(one, values), render(one, values).length)
  assert.equal(expandedLength('{{x}}'.repeat(10000), { x: 'a'.repeat(200000) }), 2000000000)
})
test('merging is non-destructive and idempotent', () => {
  const incoming = structuredClone(seed)
  incoming.cards[0].body = 'edited'
  const merged = mergeLibrary(seed, incoming)
  assert.equal(merged.cards.length, 13)
  assert.equal(mergeLibrary(merged, incoming).cards.length, 13)
  assert.notEqual(merged.cards.at(-1).id, seed.cards[0].id)
})
test('category edits apply to trash too', () => {
  const data = structuredClone(seed)
  data.cards[0].deleted = 123
  const changed = moveCategory(data, data.categories[0], '新分类')
  assert.equal(changed.cards[0].category, '新分类')
  const merged = moveCategory(changed, '新分类', '编程开发', true)
  assert.equal(merged.cards[0].category, '编程开发')
  assert.ok(!merged.categories.includes('新分类'))
})
test('corrupt imports are rejected', () => {
  for (const bad of [
    '{}',
    'null',
    '[]',
    JSON.stringify({ ...seed, cards: [seed.cards[0], seed.cards[0]] }),
  ])
    assert.throws(() => readLibrary(bad))
})
