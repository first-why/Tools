import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  decodeBytes,
  encodeBytes,
  formatJson,
  dateInputValue,
  parseTimestamp,
  dedupe,
  textStats,
  pageSelection,
  makePassword,
  passwordGroups,
  hex,
  rgbFromHex,
  rgbToHsl,
  hslToRgb,
} from '../src/logic.ts'
import { uniqueNames, move } from '../src/lib.ts'
import { renderMarkdown } from '../src/markdown.ts'

test('JSON changes whitespace only: escaped strings, duplicates, exponents, large IDs', () => {
  const tricky = JSON.stringify({ str: 'a b { [ ] } , : \\" / \n', empty: [], obj: {}, value: null })
  const source = '{"id":90071992547409913,"id":1.000e-4,"x":[' + tricky + ']}'
  for (const spaces of [0, 2, 4]) {
    const value = formatJson(source, spaces)
    assert.equal(formatJson(value, 0), source)
    assert.deepEqual(JSON.parse(value), JSON.parse(source))
  }
  assert.equal(
    formatJson(' {"a": [1,2], "b":true}', 2),
    '{\n  "a": [\n    1,\n    2\n  ],\n  "b": true\n}',
  )
  assert.throws(() => formatJson('{"x":NaN}', 0))
  assert.throws(() => formatJson('['.repeat(310) + '0' + ']'.repeat(310), 2))
})
test('Binary and UTF-8 Base64 round trip at block boundaries', () => {
  for (const n of [1, 2, 3, 24575, 24576, 24577, 100000]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => i % 256)
    assert.deepEqual(decodeBytes('data:image/png;base64,' + encodeBytes(bytes)), bytes)
  }
  const hello = new TextEncoder().encode('你好🌍')
  assert.equal(encodeBytes(hello), Buffer.from(hello).toString('base64'))
  assert.throws(() => decodeBytes('invalid%%'))
})
test('Datetime field retains milliseconds and the local offset', () => {
  for (const time of [0, -1000, 1234567890123, 1924992000123])
    assert.equal(new Date(dateInputValue(new Date(time))).getTime(), time)
  assert.equal(dateInputValue(new Date(NaN)), '')
  assert.equal(parseTimestamp('0', 'auto'), 0)
  assert.equal(parseTimestamp('-1.5', 's'), -1500)
  assert.equal(parseTimestamp('1234567890', 'auto'), 1234567890000)
  assert.equal(parseTimestamp('1234567890', 'ms'), 1234567890)
  assert.ok(Number.isNaN(parseTimestamp('1e3', 's')))
})
test('Dedupe handles line endings, blank lines, order and case', () => {
  assert.deepEqual(dedupe(' 甲\r\n甲\nB\nb\n\nA', true, true, true), {
    result: '甲\nB\nA',
    count: 3,
    removed: 3,
  })
  assert.deepEqual(dedupe(' A\nA\na\n\n', false, false, false), {
    result: ' A\nA\na\n',
    count: 4,
    removed: 1,
  })
  assert.equal(dedupe('', true, true, true).count, 0)
})
test('Chinese, emoji graphemes, English and digits are counted separately', () => {
  assert.deepEqual(textStats('中A 1\n'), [5, 1, 1, 1, 2, 7])
  assert.deepEqual(textStats(''), [0, 0, 0, 0, 0, 0])
  assert.equal(textStats('👨‍👩‍👧')[0], 1)
  assert.equal(textStats("don't open-source")[2], 2)
})
test('PDF ranges preserve selection order and repetitions, reject ambiguous entries', () => {
  assert.deepEqual(pageSelection('4， 1-3,2', 4), [3, 0, 1, 2, 1])
  for (const bad of ['0', '4-3', '3.1', '1-8', '', '2,,3', 'x', '1e1', '-4', '1,'])
    assert.throws(() => pageSelection(bad, 7))
  assert.throws(() => pageSelection('1-1000000000', 1000000000))
})
test('Duplicate file names cannot overwrite ZIP entries', () => {
  assert.deepEqual(uniqueNames(['hi.png', 'hi.png', 'HI.PNG', 'dir/sub.png', 'hi-2.png']), [
    'hi.png',
    'hi-2.png',
    'HI-3.PNG',
    'dir_sub.png',
    'hi-2-2.png',
  ])
  const a = ['first', 'second', 'third']
  assert.deepEqual(move(a, 2, 0), ['third', 'first', 'second'])
  assert.deepEqual(a, ['first', 'second', 'third'])
})
test('Selected password groups are represented, similar characters omitted', () => {
  for (let mask = 1; mask < 16; mask++) {
    const flags = passwordGroups.map((_, i) => !!(mask & (1 << i)))
    const result = makePassword(64, flags, true)
    assert.equal(result.length, 64)
    for (const [i, group] of passwordGroups.entries())
      assert.equal(
        [...result].some((c) => group.includes(c)),
        flags[i],
      )
    assert.doesNotMatch(result, /[1lI0Oo]/)
  }
  assert.equal(makePassword(8, [], false), '')
})
test('HEX, HSL and RGB round trip colors, gray, black and white', () => {
  for (let n = 0; n < 256; n++) {
    const values = [
      [n, (n * 3) % 256, 255 - n],
      [n, n, n],
    ]
    for (const rgb of values) {
      assert.deepEqual(hslToRgb(rgbToHsl(rgb)), rgb)
      assert.deepEqual(rgbFromHex(hex(rgb)), rgb)
    }
  }
  assert.equal(hex(rgbFromHex('AbC')), '#AABBCC')
  assert.equal(rgbFromHex('#X0Y'), null)
})
test('Markdown output escapes HTML and never embeds external images', () => {
  const html = renderMarkdown(
    '# Title\n\n<img src=x>\n\n![pic](https://example.org/img.jpg)\n\n[site](https://example.org)\n\n[unsafe](javascript:alert(1))',
  )
  assert.match(html, /<h1>Title<\/h1>/)
  assert.doesNotMatch(html, /<img|src="https|href="javascript:/i)
  assert.match(html, /href="https:\/\/example.org"/)
})
