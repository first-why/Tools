import type { Translator } from './ui'
import { baseName } from './lib'

export type ImageFormat = 'jpeg' | 'png' | 'webp'
export const extension = (format: ImageFormat) => (format === 'jpeg' ? 'jpg' : format)
export const imageName = (source: string, action: string, format: ImageFormat) =>
  baseName(source) + '-' + action + '.' + extension(format)
export const maxPixels = 32_000_000
export const maxEdge = 16384

export async function readImage(file: File, t: Translator) {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    if (!img.naturalWidth || !img.naturalHeight) throw new Error()
    return img
  } catch {
    throw new Error(
      t(
        '无法读取图片，请检查文件和浏览器支持的格式。',
        'Cannot open image. Check the file and browser format support.',
      ) +
        ' ' +
        file.name,
    )
  } finally {
    URL.revokeObjectURL(src)
  }
}

export function makeCanvas(width: number, height: number, t: Translator, background?: string) {
  const w = Math.max(1, Math.round(width)),
    h = Math.max(1, Math.round(height))
  if (!Number.isFinite(w * h) || w * h > maxPixels || Math.max(w, h) > maxEdge) {
    throw new Error(
      t(
        '结果尺寸过大，请缩小图片或减少拼接数量。',
        'Output is too large. Reduce dimensions or use fewer images.',
      ),
    )
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx)
    throw new Error(
      t('浏览器无法创建画布，请尝试减小尺寸。', 'Cannot create a canvas. Try a smaller size.'),
    )
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, w, h)
  }
  ctx.imageSmoothingQuality = 'high'
  return ctx
}

export function toImage(
  canvas: HTMLCanvasElement,
  format: ImageFormat,
  quality: number,
  t: Translator,
) {
  return new Promise<Blob>((resolve, reject) => {
    const mime = 'image/' + format
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.type !== mime) {
          reject(
            new Error(
              t(
                '此浏览器无法导出该格式或尺寸，请换用 PNG 或缩小图片。',
                'Cannot export this size or format. Try PNG or reduce the image size.',
              ),
            ),
          )
        } else resolve(blob)
      },
      mime,
      quality / 100,
    )
  })
}

// Search at fixed dimensions first. If even moderate JPEG/WebP quality
// overshoots the budget, resample from the original instead of re-encoding.
export async function compressToLimit(
  img: HTMLImageElement,
  format: ImageFormat,
  longEdge: number,
  kb: number,
  t: Translator,
) {
  if (!Number.isInteger(kb) || kb < 1 || kb > 102400)
    throw new Error(
      t('目标体积请输入 1 至 102400 之间的整数。', 'Use a whole number from 1 to 102400 KB.'),
    )
  const budget = kb * 1024
  const maxSide = Math.max(img.naturalWidth, img.naturalHeight)
  const pixels = img.naturalWidth * img.naturalHeight
  let edge = Math.min(
    longEdge || maxSide,
    maxEdge,
    Math.floor(maxSide * Math.sqrt((maxPixels - 50000) / pixels)),
  )
  for (let pass = 0; pass < 8; pass++) {
    const ctx = resizeImage(img, edge, t, format === 'jpeg' ? '#fff' : undefined)
    const canvas = ctx.canvas
    const best = await toImage(canvas, format, 96, t)
    if (best.size <= budget) return { blob: best, canvas }
    let low = 40,
      high = 95
    let candidate = await toImage(canvas, format, low, t)
    if (candidate.size <= budget) {
      while (low < high) {
        const mid = Math.ceil((low + high) / 2)
        const blob = await toImage(canvas, format, mid, t)
        if (blob.size <= budget) {
          low = mid
          candidate = blob
        } else high = mid - 1
      }
      return { blob: candidate, canvas }
    }
    canvas.width = 0
    if (edge <= 32) break
    edge = Math.max(32, Math.floor(edge * 0.88 * Math.sqrt(budget / candidate.size)))
  }
  throw new Error(
    t('无法达到目标大小，请提高体积上限。', 'Cannot meet this limit. Increase the target size.'),
  )
}

export type Watermark = { text: string; color: string; opacity: number; size: number; position: string }
export function drawMark(ctx: CanvasRenderingContext2D, settings: Watermark) {
  const { width: w, height: h } = ctx.canvas
  const { color, text, opacity, size, position } = settings
  if (!text.trim()) return
  ctx.save()
  ctx.fillStyle = color
  ctx.globalAlpha = opacity / 100
  const base = Math.min(w, h)
  const fs = (base * size) / 100
  ctx.font = '600 ' + fs + 'px system-ui, "Microsoft YaHei", sans-serif'
  ctx.shadowColor = '#0006'
  ctx.shadowBlur = fs * 0.14
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const padding = base * 0.05
  const maxWidth = w - padding * 2
  if (position === 'tile') {
    const diagonal = Math.hypot(w, h)
    ctx.translate(w / 2, h / 2)
    ctx.rotate(-Math.PI / 6)
    const stepX = Math.min(ctx.measureText(text).width, maxWidth) + fs * 2
    const stepY = fs * 3.8
    // Restrict work for extremely long panoramas.
    if ((diagonal / stepX) * (diagonal / stepY) > 18000) {
      ctx.restore()
      throw new RangeError('Image too long for tiled watermarks')
    }
    const cols = Math.ceil(diagonal / stepX / 2),
      rows = Math.ceil(diagonal / stepY / 2)
    for (let j = -rows; j <= rows; j++)
      for (let i = -cols; i <= cols; i++)
        ctx.fillText(text, (i + (j % 2) / 2) * stepX, j * stepY, maxWidth)
  } else if (position === 'center') ctx.fillText(text, w / 2, h / 2, maxWidth)
  else {
    ctx.textAlign = position === 'left' ? 'left' : 'right'
    ctx.fillText(text, position === 'left' ? padding : w - padding, h - padding - fs / 2, maxWidth)
  }
  ctx.restore()
}

export function resizeImage(
  img: HTMLImageElement,
  longEdge: number,
  t: Translator,
  background?: string,
) {
  const factor = longEdge ? Math.min(1, longEdge / Math.max(img.naturalWidth, img.naturalHeight)) : 1
  const ctx = makeCanvas(img.naturalWidth * factor, img.naturalHeight * factor, t, background)
  ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height)
  return ctx
}

export async function stitchImages(
  files: File[],
  vertical: boolean,
  side: number,
  gap: number,
  background: string,
  t: Translator,
) {
  const sizes = []
  for (const file of files) {
    const img = await readImage(file, t)
    sizes.push([img.naturalWidth, img.naturalHeight])
  }
  const common = side || Math.min(4096, Math.max(...sizes.map(([w, h]) => (vertical ? w : h))))
  const lengths = sizes.map(([w, h]) => Math.max(1, Math.round(common * (vertical ? h / w : w / h))))
  const full = lengths.reduce((a, b) => a + b) + gap * (files.length - 1)
  const ctx = makeCanvas(vertical ? common : full, vertical ? full : common, t, background)
  let pos = 0
  for (let i = 0; i < files.length; i++) {
    const img = await readImage(files[i], t)
    if (vertical) ctx.drawImage(img, 0, pos, common, lengths[i])
    else ctx.drawImage(img, pos, 0, lengths[i], common)
    pos += lengths[i] + gap
  }
  return ctx.canvas
}
