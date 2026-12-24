import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import {
  addNames,
  adopt,
  makeRoom,
  makeDemo,
  addRoom,
  award,
  purchase,
  ruleSet,
  csv,
  fresh,
  parseGarden,
  log,
} from '../src/garden.ts'

test('package contains only the game, optional server, launcher and guide', () => {
  const archive = unzipSync(readFileSync('ClassPetGarden.zip'))
  assert.deepEqual(
    Object.keys(archive).sort(),
    ['index.html', 'server.cjs', '启动网页.bat', '使用说明.txt'].sort(),
  )
  assert.deepEqual(Buffer.from(archive['index.html']), readFileSync('index.html'))
  assert.doesNotMatch(readFileSync('index.html', 'utf8'), /<script[^>]+\bsrc=/i)
})
test('bulk roster de-duplicates, preserves names, and parses a legacy pet', () => {
  const room = makeRoom()
  addNames(room, '张 一\n小松,小花，小松、米粒\t小花')
  assert.deepEqual(
    room.students.map((s) => s.name),
    ['张 一', '小松', '小花', '米粒'],
  )
  assert.throws(() => addNames(room, '米粒'))
  const old = {
    students: [
      {
        name: '阿星',
        id: '1',
        totalScore: 31,
        spendable: 4,
        pet: { unlockedType: 'cat', stageIndex: 0, exp: 38 },
      },
    ],
  }
  const student = parseGarden(JSON.stringify(old)).rooms[0].students[0]
  assert.deepEqual(student.pet, { speciesId: 'leaf', exp: 8, level: 2, stageIndex: 1 })
  assert.equal(student.spendable, 4)
})
test('non-negative score, group awards, no charge for adoption', () => {
  const room = makeRoom()
  addNames(room, '一号,二号,三号')
  const [a, b, c] = room.students
  assert.throws(() => adopt(room, a, 'leaf'))
  award(room, [a.id, b.id, a.id], { id: 'p', label: '演讲', pts: 20 })
  assert.equal(b.spendable, 20)
  assert.equal(c.spendable, 0)
  adopt(room, a, 'leaf')
  assert.equal(a.spendable, 20)
  assert.throws(() => adopt(room, a, 'star'))
  const before = structuredClone(a)
  assert.throws(() => purchase(room, a, 'legend'))
  assert.deepEqual(a, before)
  award(room, [a.id], { id: 'n', label: '提醒', pts: -100 })
  assert.equal(a.totalScore, 0)
  assert.equal(a.spendable, 0)
  assert.equal(a.pet.speciesId, 'leaf')
})
test('hatching and upgrades are atomic and keep surplus experience', () => {
  const room = makeRoom()
  addNames(room, '星星')
  const s = room.students[0]
  award(room, [s.id], { id: 'study', label: '努力', pts: 500 })
  adopt(room, s, 'aqua')
  assert.equal(purchase(room, s, 'legend').effect, 'evolve')
  assert.deepEqual(s.pet, { speciesId: 'aqua', exp: 20, stageIndex: 2, level: 3 })
  purchase(room, s, 'evolve')
  assert.deepEqual(s.pet, { speciesId: 'aqua', exp: 20, stageIndex: 3, level: 4 })
  const balance = s.spendable
  assert.throws(() => purchase(room, s, 'evolve'))
  assert.equal(s.spendable, balance)
  purchase(room, s, 'legend')
  assert.equal(s.pet.level, 5)
  assert.equal(s.pet.exp, 70)
  assert.equal(s.totalScore, 500)
})
test('backup import, safe room names and invalid inputs', () => {
  const data = fresh()
  addRoom(data, makeDemo())
  addRoom(data, makeDemo())
  assert.equal(data.rooms.at(-1).name, '示例班级 (2)')
  const restored = parseGarden(JSON.stringify(data))
  assert.equal(restored.rooms[1].students.length, 12)
  assert.equal(restored.current, data.current)
  assert.throws(() =>
    ruleSet([
      { label: 'A', pts: 5 },
      { label: 'A', pts: 5 },
    ]),
  )
  assert.throws(() => ruleSet([{ label: 'A', pts: 0 }]))
  for (const part of [
    { pet: { speciesId: 'bad' } },
    { pet: { speciesId: '__proto__' } },
    { spendable: -2 },
    { totalScore: 2.3 },
    { name: ' ' },
  ]) {
    const invalid = structuredClone(data)
    Object.assign(invalid.rooms[1].students[0], part)
    assert.throws(() => parseGarden(JSON.stringify(invalid)))
  }
})
test('CSV includes ties and escapes names, history has a bounded length', () => {
  const room = makeRoom()
  addNames(room, '=1+1\n小"松\n@某人')
  const text = csv(room)
  assert.match(text, /"'=1\+1"/)
  assert.match(text, /"小""松"/)
  assert.match(text, /"'@某人"/)
  assert.equal(text.split('\r\n').filter((r) => r.startsWith('"1",')).length, 3)
  for (let i = 0; i < 350; i++) log(room, String(i))
  assert.equal(room.logs.length, 300)
  assert.equal(room.logs.at(-1).text, '50')
})
