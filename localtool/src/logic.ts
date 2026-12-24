// Validate with the platform parser, then rewrite only whitespace. Number spelling,
// duplicate keys and member ordering survive formatting and minification.
export function formatJson(source: string, indent: number) {
  JSON.parse(source)
  if (![0, 2, 4].includes(indent)) throw RangeError('Invalid indentation')
  const tokens = source.match(/"(?:\\.|[^"\\])*"|[{}[\],:]|[^\s{}[\],:"]+/g) || []
  let depth = 0
  let out = ''
  let previous = ''
  function newline() {
    if (!indent) return ''
    if (depth > 300) throw RangeError('JSON nesting exceeds 300')
    return '\n' + ' '.repeat(depth * indent)
  }
  for (const token of tokens) {
    const afterOpening = previous === '[' || previous === '{'
    const closing = token === ']' || token === '}'
    if (closing) depth--
    if ((closing && !afterOpening) || (!closing && (afterOpening || previous === ','))) out += newline()
    out += token
    if (token === ':' && indent) out += ' '
    if (token === '[' || token === '{') depth++
    previous = token
  }
  return out
}

export function encodeBytes(bytes: Uint8Array) {
  const blocks = []
  for (let i = 0; i < bytes.length; i += 0x6000) {
    blocks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 0x6000))))
  }
  return blocks.join('')
}

export function decodeBytes(input: string) {
  const encoded = input
    .trim()
    .replace(/^data:[^,]*;base64,/i, '')
    .replace(/\s/g, '')
  const data = atob(encoded)
  return Uint8Array.from(data, (c) => c.charCodeAt(0))
}

export function parseTimestamp(source: string, unit: string) {
  const digits = source.trim()
  if (!/^-?\d+(\.\d+)?$/.test(digits)) return NaN
  const seconds =
    unit === 's' || (unit === 'auto' && digits.replace(/^-/, '').split('.')[0].length <= 10)
  const ms = Number(digits) * (seconds ? 1000 : 1)
  const date = new Date(Math.trunc(ms))
  return date.getUTCFullYear() > 0 && date.getUTCFullYear() < 10000 ? date.getTime() : NaN
}

export function dateInputValue(date: Date) {
  if (!Number.isFinite(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, -1)
}

export function dedupe(source: string, trim: boolean, ignoreCase: boolean, ignoreBlank: boolean) {
  const seen = new Set<string>()
  const lines = source ? source.split(/\r\n?|\n/) : []
  const distinct = lines
    .map((line) => (trim ? line.trim() : line))
    .filter((line) => {
      if (!line.trim() && ignoreBlank) return false
      const key = ignoreCase ? line.toLowerCase() : line
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  return {
    result: distinct.join('\n'),
    count: distinct.length,
    removed: lines.length - distinct.length,
  }
}

export function textStats(text: string) {
  const parts =
    typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)
      : text
  let chars = 0
  for (const _ of parts) chars++
  return [
    chars,
    text.match(/\p{Script=Han}/gu)?.length ?? 0,
    text.match(/[a-z]+(?:['’-][a-z]+)*/gi)?.length ?? 0,
    text.match(/\d/g)?.length ?? 0,
    text ? text.split(/\r\n?|\n/).length : 0,
    new TextEncoder().encode(text).length,
  ]
}

// Preserve page order, including explicitly repeated page numbers.
export function pageSelection(input: string, max: number) {
  const out: number[] = []
  for (const term of input.replaceAll('，', ',').split(',')) {
    const m = term.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/)
    if (!m) throw RangeError()
    const start = Number(m[1]),
      end = Number(m[2] ?? m[1])
    if (start < 1 || end > max || end < start || out.length + end - start + 1 > 5000) throw RangeError()
    for (let i = start; i <= end; i++) out.push(i - 1)
  }
  return out
}

export const passwordGroups = [
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  'abcdefghijklmnopqrstuvwxyz',
  '0123456789',
  '!@#$%^&*()-_=+[]{}:,.?',
]
function randomIndex(length: number) {
  const n = new Uint32Array(1)
  const limit = 2 ** 32 - (2 ** 32 % length)
  do {
    crypto.getRandomValues(n)
  } while (n[0] >= limit)
  return n[0] % length
}
export function makePassword(count: number, selected: boolean[], noSimilar: boolean) {
  const groups = passwordGroups
    .filter((_, i) => selected[i])
    .map((group) => (noSimilar ? group.replace(/[1lI0Oo]/g, '') : group))
  if (!groups.length || !Number.isInteger(count) || count < groups.length || count > 128) return ''
  const characters = groups.join('')
  const sample = (source: string) => source[randomIndex(source.length)]
  const output = groups.map(sample)
  while (output.length < count) output.push(sample(characters))
  for (let i = count - 1; i > 0; i--) {
    const j = randomIndex(i + 1)
    const tmp = output[i]
    output[i] = output[j]
    output[j] = tmp
  }
  return output.join('')
}

export function hex(rgb: number[]) {
  return (
    '#' +
    rgb
      .map((c) => Math.round(c).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}
export function rgbFromHex(source: string) {
  let digits = source.replace(/^#/, '')
  if (digits.length === 3)
    digits = digits
      .split('')
      .map((c) => c + c)
      .join('')
  if (!/^[a-f\d]{6}$/i.test(digits)) return null
  return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16))
}
export function rgbToHsl(rgb: number[]) {
  const [r, g, b] = rgb.map((c) => c / 255)
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b)
  const d = max - min,
    l = (max + min) / 2
  if (!d) return [0, 0, l * 100]
  const h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, (100 * d) / (1 - Math.abs(2 * l - 1)), l * 100]
}
export function hslToRgb([h, s, l]: number[]) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const channel = (i: number) => {
    const k = (i + h / 30) % 12
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return [channel(0), channel(8), channel(4)]
}
