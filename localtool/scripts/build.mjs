import { build } from 'vite'
import { strToU8, zipSync } from 'fflate'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'

// Collect notices only for packages that are included in the offline bundle.
const modules = new Set()
await build({
  plugins: [
    {
      name: 'offline-notices',
      generateBundle(_, files) {
        for (const file of Object.values(files)) {
          if (file.type !== 'chunk') continue
          for (const source of Object.keys(file.modules)) {
            const name = source.replaceAll('\\', '/').split('/node_modules/').at(-1)
            if (!source.includes('node_modules/') || !name) continue
            modules.add(
              name
                .split('/')
                .slice(0, name.startsWith('@') ? 2 : 1)
                .join('/'),
            )
          }
        }
      },
      enforce: 'pre',
    },
  ],
})
const licenses = [await readFile('LICENSE', 'utf8')]
for (const name of [...modules].sort()) {
  const base = resolve('node_modules', name)
  const pkg = JSON.parse(await readFile(resolve(base, 'package.json'), 'utf8'))
  const files = (await readdir(base))
    .filter((path) => /^(license|licence|copying|notice)([.-]|$)/i.test(path))
    .sort()
  if (!files.length) throw Error('Missing notice for ' + name)
  const sections = await Promise.all(files.map((path) => readFile(resolve(base, path), 'utf8')))
  licenses.push([name + ' ' + pkg.version + ' (' + pkg.license + ')', ...sections].join('\n'))
}
const notices = licenses
  .map((text) => text.trim())
  .join('\n\n----\n\n')
  .replaceAll('\r\n', '\n')
let html = (await readFile('dist/index.html', 'utf8')).replaceAll('\r\n', '\n')
const scripts = Array.from(html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))
if (scripts.length !== 1 || /<script[^>]* src=|<link[^>]*stylesheet/i.test(html))
  throw Error('External asset or unexpected script')
const hash = createHash('sha256').update(scripts[0][1]).digest('base64')
const policy =
  "default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'sha256-" +
  hash +
  "'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'"
html = html.replace(
  '<head>',
  '<head>\n    <meta http-equiv="Content-Security-Policy" content="' + policy + '">',
)
html = html.replace(
  '</body>',
  () =>
    '<template id="notices">' +
    notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
    '</template></body>',
)
await writeFile('LocalTool.html', html)
// A ZIP downloads reliably even on hosts that display raw HTML as text.
// Use the release date instead of the build clock for a repeatable archive.
const archive = zipSync(
  { 'LocalTool.html': strToU8(html) },
  { mtime: new Date(2026, 11, 24), level: 9 },
)
await writeFile('LocalTool.zip', archive)
console.log(
  'LocalTool.html •',
  Math.ceil(Buffer.byteLength(html) / 1024),
  'KiB •',
  modules.size,
  'packages',
)
