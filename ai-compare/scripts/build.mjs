import { build } from 'esbuild'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { strToU8, zipSync } from 'fflate'
import { createHash } from 'node:crypto'
import { basename } from 'node:path'

const name = 'AI-Compare'
const bundle = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  write: false,
  minify: true,
  metafile: true,
  format: 'iife',
  target: 'es2022',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  outdir: 'dist',
  legalComments: 'none',
  charset: 'utf8',
})
const sources = Object.fromEntries(
  bundle.outputFiles.map((item) => [basename(item.path), item.text.replaceAll('\r\n', '\n')]),
)
const inline = sources['main.js'].replace(/<\/script/gi, '<\\/script')
const digest = createHash('sha256').update(inline).digest('base64')
const policy =
  "default-src 'none'; base-uri 'none'; form-action 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'sha256-" +
  digest +
  "'; connect-src 'self'"
const packages = [
  ...new Set(
    Object.keys(bundle.metafile.inputs)
      .filter((path) => path.startsWith('node_modules/'))
      .map((path) => path.split('/')[1]),
  ),
].sort()
const notices = [await readFile('LICENSE', 'utf8')]
for (const pkg of packages) {
  const root = 'node_modules/' + pkg + '/'
  const files = (await readdir(root))
    .filter((f) => /^(license|licence|copying|notice)([.-]|$)/i.test(f))
    .sort()
  if (!files.length) throw Error('Missing license for ' + pkg)
  notices.push(
    pkg + '\n' + (await Promise.all(files.map((f) => readFile(root + f, 'utf8')))).join('\n'),
  )
}
const credits = notices
  .map((x) => x.trim())
  .join('\n\n---\n\n')
  .replaceAll('\r\n', '\n')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="#5555e7"/><text x="8" y="24" font-family="Arial" font-size="22" font-weight="bold" fill="white">A</text></svg>'
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name} · 多模型对比</title><link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svg)}"><style>${sources['main.css']}</style></head><body><div id="root"></div><noscript>请在浏览器中启用 JavaScript</noscript><template id="licenses">${credits}</template><script>${inline}</script></body></html>`
await writeFile(name + '.html', html)
const files = { ['runtime/' + name + '.html']: strToU8(html) }
for (const filename of [
  '启动 AI-Compare.cmd',
  'start.mjs',
  'server.mjs',
  'providers.mjs',
  '使用说明.txt',
  '.env.example',
  'LICENSE',
]) {
  const src = (await readFile(filename, 'utf8')).replaceAll('\r\n', '\n')
  const path = filename.endsWith('.cmd') || filename.endsWith('.txt') ? filename : 'runtime/' + filename
  files[path] = strToU8(filename.endsWith('.cmd') ? src.replaceAll('\n', '\r\n') : src)
}
await writeFile(name + '.zip', zipSync(files, { level: 9, mtime: new Date(2026, 11, 24) }))
console.log(
  name,
  Math.ceil(Buffer.byteLength(html) / 1024) + ' KiB',
  Object.keys(files).length,
  'file(s) in ZIP',
)
