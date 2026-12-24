import { PDFDocument, PageSizes } from 'pdf-lib'
import type { Output, Translator } from './ui'
import { toBytes, baseName } from './lib'
import { pageSelection } from './logic'
import { readImage, resizeImage, toImage } from './images'

export async function readPdf(file: File, t: Translator) {
  try {
    const doc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false })
    if (!doc.getPageCount()) throw new Error()
    return doc
  } catch {
    throw new Error(
      t(
        '无法读取 PDF，请检查文件是否受密码保护、已损坏或没有页面。',
        'Cannot open PDF. Check for password protection, damage or empty pages.',
      ) +
        ' ' +
        file.name,
    )
  }
}

async function writePdf(doc: PDFDocument, name: string, t: Translator): Promise<Output> {
  const bytes = await doc.save()
  return {
    blob: new Blob([toBytes(bytes)], { type: 'application/pdf' }),
    name: name + '.pdf',
    info: doc.getPageCount() + t(' 页', ' page(s)'),
  }
}

async function copyPages(dest: PDFDocument, source: PDFDocument, indices: number[]) {
  const pages = await dest.copyPages(source, indices)
  for (const page of pages) dest.addPage(page)
}

export async function mergePdfs(files: File[], t: Translator) {
  const dest = await PDFDocument.create()
  for (const file of files) {
    const source = await readPdf(file, t)
    await copyPages(dest, source, source.getPageIndices())
  }
  return [await writePdf(dest, 'merged', t)]
}

export async function splitPdf(file: File, each: boolean, range: string, t: Translator) {
  const doc = await readPdf(file, t)
  const name = baseName(file.name)
  const count = doc.getPageCount()
  const results: Output[] = []
  if (each) {
    for (const i of doc.getPageIndices()) {
      const dest = await PDFDocument.create()
      await copyPages(dest, doc, [i])
      results.push(
        await writePdf(dest, name + '-' + String(i + 1).padStart(String(count).length, '0'), t),
      )
    }
  } else {
    let pages
    try {
      pages = pageSelection(range, count)
    } catch {
      throw new Error(
        t(
          '页码无效。请使用 1 到 ' + count + ' 之间的页码，例如 1, 3-5，最多提取 5000 页。',
          'Use pages from 1 to ' + count + ' in ranges like 1, 3-5. Limit 5,000 pages.',
        ),
      )
    }
    const dest = await PDFDocument.create()
    await copyPages(dest, doc, pages)
    results.push(await writePdf(dest, name + '-selected', t))
  }
  return results
}

export async function imagesToPdf(files: File[], a4: boolean, t: Translator) {
  const doc = await PDFDocument.create()
  for (const file of files) {
    const image = await readImage(file, t)
    const png = file.type === 'image/png'
    const { canvas } = resizeImage(image, 4096, t, '#fff')
    const blob = await toImage(canvas, png ? 'png' : 'jpeg', 93, t)
    canvas.width = 0
    const bytes = await blob.arrayBuffer()
    const embedded = png ? await doc.embedPng(bytes) : await doc.embedJpg(bytes)
    const [w, h] = a4 ? PageSizes.A4 : [embedded.width * 0.75, embedded.height * 0.75]
    const margin = a4 ? 24 : 0
    const page = doc.addPage([w, h])
    const { width, height } = embedded.scaleToFit(w - 2 * margin, h - 2 * margin)
    page.drawImage(embedded, { x: (w - width) / 2, y: (h - height) / 2, width, height })
  }
  return [await writePdf(doc, 'photos', t)]
}
