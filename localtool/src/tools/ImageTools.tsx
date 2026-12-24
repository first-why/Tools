import { useEffect, useRef, useState } from 'react'
import { centerCrop, makeAspectCrop, ReactCrop, type PercentCrop } from 'react-image-crop'
import { Crop, Play } from 'lucide-react'
import { Field, FilePicker, Results, Run, useJob, useUI, useUrl, type Output } from '../ui'
import {
  compressToLimit,
  drawMark,
  imageName,
  makeCanvas,
  readImage,
  resizeImage,
  stitchImages,
  toImage,
  type ImageFormat,
  type Watermark,
} from '../images'
import { fileSize } from '../lib'
import type { ToolId } from '../catalog'

const defaultMark: Watermark = {
  text: '© LocalTool',
  color: '#ffffff',
  opacity: 65,
  size: 5,
  position: 'right',
}
const fullCrop: PercentCrop = { x: 0, y: 0, width: 100, height: 100, unit: '%' }

function ImagePreview({ item }: { item: Output }) {
  const src = useUrl(item.blob)
  const { t } = useUI()
  return (
    <div className="image-preview">
      <img src={src || undefined} alt={t('输出预览', 'Result preview')} />
    </div>
  )
}

function MarkPreview({ file, settings }: { file: File; settings: Watermark }) {
  const { t } = useUI()
  const preview = useRef<HTMLCanvasElement>(null)
  const [image, setImage] = useState<HTMLImageElement>()
  const [error, setError] = useState('')
  useEffect(() => {
    let valid = true
    setImage(undefined)
    setError('')
    readImage(file, t)
      .then((img) => {
        if (valid) setImage(img)
      })
      .catch((err) => {
        if (valid) setError(err.message)
      })
    return () => {
      valid = false
    }
  }, [file, t])
  useEffect(() => {
    if (!image || !preview.current) return
    const canvas = preview.current
    const ratio = Math.min(1200 / Math.max(image.naturalWidth, image.naturalHeight), 1)
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    try {
      drawMark(ctx, settings)
      setError('')
    } catch {
      setError(t('请使用单个水印或增大字号。', 'Use a larger or single watermark.'))
    }
  }, [image, settings, t])
  return (
    <div className="image-preview">
      {error && <small>{error}</small>}
      <canvas ref={preview} hidden={!!error} />
    </div>
  )
}

function CropEditor({
  file,
  crop,
  change,
}: {
  file: File
  crop: PercentCrop
  change: (value: PercentCrop) => void
}) {
  const { t } = useUI()
  const url = useUrl(file)
  const [size, setSize] = useState([0, 0])
  const [aspect, setAspect] = useState(0)
  const [error, setError] = useState(false)
  const [w, h] = size
  function choose(value: number) {
    setAspect(value)
    if (!value || !w) {
      change(fullCrop)
      return
    }
    const dim = w / h > value ? { height: 95 } : { width: 95 }
    change(centerCrop(makeAspectCrop({ unit: '%', ...dim }, value, w, h), w, h))
  }
  return (
    <div className="stack">
      <div className="row">
        {[
          [t('自由', 'Free'), 0],
          ['1:1', 1],
          ['4:3', 4 / 3],
          ['16:9', 16 / 9],
          ['9:16', 9 / 16],
          ['2.35:1', 2.35],
        ].map(([label, value]) => (
          <button
            key={label}
            className={'btn ' + (aspect === value ? 'selected' : '')}
            onClick={() => choose(+value)}
          >
            {label}
          </button>
        ))}
        <small>
          {Math.round((w * crop.width) / 100)} × {Math.round((h * crop.height) / 100)} px
        </small>
      </div>
      <div className="image-preview crop-stage">
        {error ? (
          <span>{t('无法显示图片，请更换文件。', 'Cannot display this image.')}</span>
        ) : (
          url && (
            <ReactCrop
              minWidth={1}
              minHeight={1}
              keepSelection
              ruleOfThirds
              crop={crop}
              aspect={aspect || undefined}
              onChange={(_, percent) => change(percent)}
            >
              <img
                src={url}
                alt={t('拖动边角调整裁剪范围', 'Adjust the corners to crop')}
                onError={() => setError(true)}
                onLoad={(e) => setSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
              />
            </ReactCrop>
          )
        )}
      </div>
      <small>
        {t(
          '拖动边框或四角调整范围，拖动选区中间可以移动。',
          'Drag the corners to resize or the center to move.',
        )}
      </small>
    </div>
  )
}

export function ImageTools({ id }: { id: ToolId }) {
  const { t } = useUI()
  const [files, setFiles] = useState<File[]>([])
  const job = useJob()
  const [progress, setProgress] = useState('')
  const [format, setFormat] = useState<ImageFormat>(id === 'compress' ? 'jpeg' : 'png')
  const [quality, setQuality] = useState(80)
  const [bySize, setBySize] = useState(false)
  const [target, setTarget] = useState('200')
  const [edge, setEdge] = useState('0')
  const [mark, setMark] = useState<Watermark>(defaultMark)
  const [crop, setCrop] = useState(fullCrop)
  const [vertical, setVertical] = useState(true)
  const [gap, setGap] = useState(0)
  const [background, setBackground] = useState('#ffffff')
  const [index, setIndex] = useState(0)
  const single = id === 'crop'
  const stitch = id === 'stitch'
  const compress = id === 'compress'
  const watermark = id === 'watermark'
  const needsTwo = stitch && files.length < 2
  const canResize = compress || id === 'convert' || stitch
  const change = (value: File[]) => {
    setFiles(value)
    job.reset()
    setCrop(fullCrop)
    setIndex((i) => i + 1)
  }
  const process = async (): Promise<Output[]> => {
    if (watermark && !mark.text.trim()) throw new Error(t('请输入水印文字。', 'Enter watermark text.'))
    if (stitch) {
      const canvas = await stitchImages(files, vertical, +edge, gap, background, t)
      return [
        {
          blob: await toImage(canvas, 'png', 100, t),
          name: 'joined.png',
          info: canvas.width + ' × ' + canvas.height + ' px',
        },
      ]
    }
    const outputs: Output[] = []
    for (const [i, file] of files.entries()) {
      setProgress(i + 1 + ' / ' + files.length)
      const img = await readImage(file, t)
      let canvas: HTMLCanvasElement
      let blob: Blob
      if (compress && bySize) {
        const bounded = await compressToLimit(img, format, +edge, +target, t)
        canvas = bounded.canvas
        blob = bounded.blob
      } else {
        let ctx: CanvasRenderingContext2D
        if (single) {
          if (crop.width <= 0 || crop.height <= 0)
            throw new Error(t('请先选择裁剪区域。', 'Select an area to crop.'))
          const w = img.naturalWidth / 100,
            h = img.naturalHeight / 100
          ctx = makeCanvas(crop.width * w, crop.height * h, t, format === 'jpeg' ? '#fff' : undefined)
          ctx.drawImage(
            img,
            w * crop.x,
            h * crop.y,
            w * crop.width,
            h * crop.height,
            0,
            0,
            ctx.canvas.width,
            ctx.canvas.height,
          )
        } else {
          ctx = resizeImage(img, +edge, t, format === 'jpeg' ? '#fff' : undefined)
          if (watermark) drawMark(ctx, mark)
        }
        canvas = ctx.canvas
        blob = await toImage(canvas, format, quality, t)
      }
      let info = canvas.width + ' × ' + canvas.height + ' px'
      if (compress) {
        const diff = (1 - blob.size / file.size) * 100
        info +=
          ' · ' +
          t('原图 ', 'Original ') +
          fileSize(file.size) +
          ' · ' +
          (diff >= 0 ? t('减小 ', 'Saved ') : t('增大 ', 'Larger by ')) +
          Math.abs(diff).toFixed(1) +
          '%'
      }
      outputs.push({ blob, name: imageName(file.name, id, format), info })
      canvas.width = 0
    }
    return outputs
  }
  const action = single
    ? t('裁剪图片', 'Crop')
    : compress
      ? t('开始压缩', 'Compress')
      : stitch
        ? t('开始拼接', 'Join images')
        : watermark
          ? t('添加水印', 'Add watermark')
          : t('开始转换', 'Convert')
  return (
    <div className="stack">
      <FilePicker files={files} onChange={change} busy={job.busy} multiple={!single} />
      <fieldset disabled={job.busy} onChange={job.reset} className="stack">
        {single && files[0] && (
          <CropEditor
            key={index}
            file={files[0]}
            crop={crop}
            change={(value) => {
              job.reset()
              setCrop(value)
            }}
          />
        )}
        {watermark && (
          <>
            <div className="cols">
              <Field label={t('水印文字', 'Watermark text')}>
                <input
                  maxLength={100}
                  value={mark.text}
                  onChange={(e) => setMark({ ...mark, text: e.target.value })}
                />
              </Field>
              <Field label={t('位置', 'Position')}>
                <select
                  value={mark.position}
                  onChange={(e) => setMark({ ...mark, position: e.target.value })}
                >
                  <option value="right">{t('右下角', 'Bottom right')}</option>
                  <option value="left">{t('左下角', 'Bottom left')}</option>
                  <option value="center">{t('居中', 'Center')}</option>
                  <option value="tile">{t('斜向平铺', 'Tiled diagonally')}</option>
                </select>
              </Field>
            </div>
            <div className="controls">
              <Field label={t('字号', 'Size') + ' · ' + mark.size + '%'}>
                <input
                  type="range"
                  min="2"
                  max="18"
                  value={mark.size}
                  onChange={(e) => setMark({ ...mark, size: +e.target.value })}
                />
              </Field>
              <Field label={t('不透明度', 'Opacity') + ' · ' + mark.opacity + '%'}>
                <input
                  type="range"
                  min="5"
                  max="100"
                  value={mark.opacity}
                  onChange={(e) => setMark({ ...mark, opacity: +e.target.value })}
                />
              </Field>
              <Field label={t('颜色', 'Color')}>
                <input
                  type="color"
                  value={mark.color}
                  onChange={(e) => setMark({ ...mark, color: e.target.value })}
                />
              </Field>
            </div>
            {files[0] && <MarkPreview file={files[0]} settings={mark} />}
          </>
        )}
        {compress && (
          <div className="row checks">
            <label>
              <input
                type="radio"
                name="compression"
                checked={!bySize}
                onChange={() => setBySize(false)}
              />
              {t('自选画质', 'Set quality')}
            </label>
            <label>
              <input
                type="radio"
                name="compression"
                checked={bySize}
                onChange={() => setBySize(true)}
              />
              {t('限制文件大小', 'Target file size')}
            </label>
          </div>
        )}
        {stitch && (
          <div className="controls">
            <Field label={t('拼接方向', 'Direction')}>
              <select
                value={vertical ? 'v' : 'h'}
                onChange={(e) => setVertical(e.target.value === 'v')}
              >
                <option value="v">{t('纵向拼接', 'Vertical')}</option>
                <option value="h">{t('横向拼接', 'Horizontal')}</option>
              </select>
            </Field>
            <Field label={t('间距', 'Gap') + ' · ' + gap + ' px'}>
              <input
                type="range"
                min="0"
                max="80"
                value={gap}
                onChange={(e) => setGap(+e.target.value)}
              />
            </Field>
            <Field label={t('背景颜色', 'Background')}>
              <input type="color" value={background} onChange={(e) => setBackground(e.target.value)} />
            </Field>
          </div>
        )}
        <div className="controls">
          {!stitch && (
            <Field label={t('输出格式', 'Export format')}>
              <select value={format} onChange={(e) => setFormat(e.target.value as ImageFormat)}>
                <option value="jpeg">JPG</option>
                {!compress && <option value="png">PNG</option>}
                <option value="webp">WebP</option>
              </select>
            </Field>
          )}
          {canResize && (
            <Field
              label={
                stitch
                  ? vertical
                    ? t('统一宽度', 'Width')
                    : t('统一高度', 'Height')
                  : t('限制长边', 'Longest side')
              }
            >
              <select value={edge} onChange={(e) => setEdge(e.target.value)}>
                <option value="0">
                  {stitch
                    ? t('自动（最大 4096 px）', 'Auto (up to 4096 px)')
                    : bySize
                      ? t('自动缩放', 'Auto scale')
                      : t('保持原尺寸', 'Keep dimensions')}
                </option>
                {[480, 720, 1080, 1280, 1920, 2560, 3840].map((n) => (
                  <option key={n} value={n}>
                    {n} px
                  </option>
                ))}
              </select>
            </Field>
          )}
          {bySize && (
            <Field label={t('每张上限（KB）', 'Limit per image (KB)')}>
              <input
                type="number"
                min="1"
                max="102400"
                step="1"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </Field>
          )}
          {!stitch && !bySize && format !== 'png' && (
            <Field label={t('画质', 'Quality') + ' · ' + quality + '%'}>
              <input
                type="range"
                min={5}
                max={100}
                value={quality}
                onChange={(e) => setQuality(+e.target.value)}
              />
            </Field>
          )}
        </div>
        {stitch ? (
          <small>
            {t(
              '请至少选择两张图片。结果导出为 PNG，最长边上限 16384 px。',
              'Choose at least two images. Output is PNG, up to 16,384 px on a side.',
            )}
          </small>
        ) : (
          <small>
            {format === 'jpeg' &&
              t('JPG 的透明区域将填充为白色。', 'JPG fills transparent areas with white. ')}
            {bySize
              ? t(
                  '优先调整画质，必要时自动缩小尺寸。请检查导出后的清晰度。',
                  'Quality is adjusted first, then dimensions if needed. Check the output.',
                )
              : compress
                ? t(
                    '已优化的图片再次压缩可能变大，请对比结果。',
                    'Already optimized images may become larger. Check the result.',
                  )
                : t(
                    '导出静态图片，不保留原始元数据。',
                    'Still images only. Original metadata is discarded.',
                  )}
          </small>
        )}
      </fieldset>
      <div className="row">
        <Run busy={job.busy} disabled={!files.length || needsTwo} onClick={() => job.run(process)}>
          {single ? <Crop /> : <Play />}
          {action}
        </Run>
        {job.busy && files.length > 1 && !stitch && <small>{progress}</small>}
      </div>
      <Results {...job} />
      {!watermark && job.results.length > 0 && <ImagePreview item={job.results[0]} />}
    </div>
  )
}
