import { useEffect, useState } from 'react'
import { Download, QrCode, RefreshCw } from 'lucide-react'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { CopyButton, ErrorBox, Field, FilePicker, TextArea, useUI, useUrl } from '../ui'
import { saveFile } from '../lib'
import { readImage, resizeImage } from '../images'
import { hex, hslToRgb, makePassword, rgbFromHex, rgbToHsl } from '../logic'
import type { ToolId } from '../catalog'

function QrCreator() {
  const { t } = useUI()
  const [text, setText] = useState('')
  const [width, setWidth] = useState(512)
  const [level, setLevel] = useState<'M' | 'Q' | 'H'>('M')
  const [blob, setBlob] = useState<Blob>()
  const [error, setError] = useState('')
  const src = useUrl(blob)
  useEffect(() => {
    setBlob(undefined)
    setError('')
    if (!text) return
    let valid = true
    const timer = setTimeout(async () => {
      try {
        if (text.length > 4096) throw RangeError()
        const canvas = await QRCode.toCanvas(text, { width, margin: 4, errorCorrectionLevel: level })
        canvas.toBlob((result) => {
          if (valid && result) setBlob(result)
        }, 'image/png')
      } catch {
        if (valid)
          setError(
            t('内容过长，请缩短内容或降低纠错等级。', 'Shorten the text or lower error correction.'),
          )
      }
    }, 150)
    return () => {
      clearTimeout(timer)
      valid = false
    }
  }, [text, width, level, t])
  return (
    <div className="cols">
      <div className="stack">
        <TextArea
          rows={6}
          label={t('二维码内容', 'QR content')}
          value={text}
          set={setText}
          placeholder={t('输入文字或粘贴链接…', 'Enter text or a URL…')}
        />
        <div className="controls">
          <Field label={t('图片尺寸', 'Image size')}>
            <select value={width} onChange={(e) => setWidth(+e.target.value)}>
              {[256, 512, 1024, 2048].map((x) => (
                <option key={x} value={x}>
                  {x} × {x}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('纠错等级', 'Error correction')}>
            <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
              <option value="M">{t('中等', 'Medium')} · M</option>
              <option value="Q">{t('较高', 'Quartile')} · Q</option>
              <option value="H">{t('最高', 'High')} · H</option>
            </select>
          </Field>
        </div>
        <ErrorBox>{error}</ErrorBox>
      </div>
      <div className="qr-stage">
        <div className="qr-image">
          {blob && src ? (
            <img src={src} alt={t('生成的二维码', 'Generated QR code')} />
          ) : (
            <QrCode size={68} strokeWidth={1.35} />
          )}
        </div>
        <button
          className="btn primary"
          disabled={!blob}
          onClick={() => blob && saveFile(blob, 'qr.png')}
        >
          <Download />
          {t('下载 PNG', 'Download PNG')}
        </button>
      </div>
    </div>
  )
}

function QrReader() {
  const { t } = useUI()
  const [files, setFiles] = useState<File[]>([])
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let valid = true
    setResult('')
    setError('')
    if (!files.length) return
    setBusy(true)
    async function run() {
      try {
        const image = await readImage(files[0], t)
        if (!valid) return
        const ctx = resizeImage(image, 2400, t, '#fff')
        const { width, height } = ctx.canvas
        const pixels = ctx.getImageData(0, 0, width, height)
        const qr = jsQR(pixels.data, width, height, { inversionAttempts: 'attemptBoth' })
        if (!qr)
          throw new Error(
            t(
              '未找到二维码。请裁剪掉多余背景，保留完整边框后重试。',
              'No QR code found. Crop excess background and keep the code border intact.',
            ),
          )
        setResult(qr.data)
      } catch (e) {
        if (valid) setError((e as Error).message)
      } finally {
        if (valid) setBusy(false)
      }
    }
    void run()
    return () => {
      valid = false
    }
  }, [files, t])
  return (
    <div className="stack">
      <FilePicker files={files} onChange={setFiles} busy={busy} />
      <ErrorBox>{error}</ErrorBox>
      <TextArea
        rows={5}
        label={busy ? t('识别中…', 'Reading…') : t('识别结果', 'Decoded text')}
        value={result}
        extra={<CopyButton value={result} />}
      />
      <small>
        {t(
          '只显示识别出的文字，不会自动访问二维码中的网址。',
          'Links in QR codes are shown as plain text and never opened automatically.',
        )}
      </small>
    </div>
  )
}

function Password() {
  const { t } = useUI()
  const [length, setLength] = useState(20)
  const [selected, setSelected] = useState([true, true, true, true])
  const [avoid, setAvoid] = useState(true)
  const [value, setValue] = useState(() => makePassword(length, selected, avoid))
  function update(count = length, sets = selected, similar = avoid) {
    setLength(count)
    setSelected(sets)
    setAvoid(similar)
    setValue(makePassword(count, sets, similar))
  }
  const labels = [
    t('大写字母 A–Z', 'Uppercase A–Z'),
    t('小写字母 a–z', 'Lowercase a–z'),
    t('数字 0–9', 'Digits 0–9'),
    t('特殊符号 !@#', 'Symbols !@#'),
  ]
  return (
    <div className="stack">
      <div className="banner row space">
        <output className="password mono">{value}</output>
        <div className="row">
          <button className="btn" onClick={() => update()}>
            <RefreshCw />
            {t('重新生成', 'Regenerate')}
          </button>
          <CopyButton primary value={value} />
        </div>
      </div>
      <Field label={t('密码长度', 'Length') + ' · ' + length}>
        <input
          type="range"
          min={8}
          max={128}
          value={length}
          onChange={(e) => update(+e.target.value)}
        />
      </Field>
      <div className="row checks">
        {labels.map((label, i) => (
          <label key={label}>
            <input
              type="checkbox"
              checked={selected[i]}
              disabled={selected[i] && selected.filter(Boolean).length === 1}
              onChange={() =>
                update(
                  length,
                  selected.map((v, j) => (i === j ? !v : v)),
                )
              }
            />
            {label}
          </label>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={avoid}
          onChange={(e) => update(length, selected, e.target.checked)}
        />
        {t('排除易混淆字符', 'Exclude similar characters')} (1 l I 0 O o)
      </label>
      <small>
        {t(
          '使用浏览器的随机数生成器，工具不会保存密码。复制后请留意系统剪贴板历史。',
          'Generated using browser randomness. The tool does not store passwords. Your system clipboard may keep copies.',
        )}
      </small>
    </div>
  )
}

function Color() {
  const { t } = useUI()
  const [raw, setRaw] = useState('#4656E8')
  const [rgb, setRgb] = useState([70, 86, 232])
  const [error, setError] = useState(false)
  const color = hex(rgb)
  const [h, s, l] = rgbToHsl(rgb)
  function select(c: string) {
    setRaw(c)
    setError(false)
    let value = rgbFromHex(c.trim())
    const components = c
      .trim()
      .match(/^(rgb|hsl)\(\s*([\d.]+)\s*,\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*\)$/i)
    if (components) {
      const [, type, a, b, p1, c, p2] = components
      const parts = [+a, +b, +c]
      if (
        type.toLowerCase() === 'rgb' &&
        !p1 &&
        !p2 &&
        parts.every((n) => Number.isInteger(n) && n <= 255)
      )
        value = parts
      if (type.toLowerCase() === 'hsl' && p1 && p2 && +a <= 360 && +b <= 100 && +c <= 100)
        value = hslToRgb(parts)
    }
    if (value) setRgb(value)
    else setError(true)
  }
  const formats = [
    ['HEX', color],
    ['RGB', 'rgb(' + rgb.join(', ') + ')'],
    ['HSL', 'hsl(' + h.toFixed(1) + ', ' + s.toFixed(1) + '%, ' + l.toFixed(1) + '%)'],
  ]
  return (
    <div className="stack">
      <div className="cols">
        <label className="big-color" style={{ backgroundColor: color }}>
          <input
            aria-label={t('打开取色器', 'Choose a color')}
            type="color"
            value={color.toLowerCase()}
            onChange={(e) => select(e.target.value.toUpperCase())}
          />
          <span>{t('点击取色', 'Pick a color')}</span>
        </label>
        <div className="stack">
          <Field
            label={t('输入颜色', 'Color input')}
            hint="#4656E8 · rgb(70, 86, 232) · hsl(234, 78%, 59%)"
          >
            <input className="mono" value={raw} onChange={(e) => select(e.target.value)} />
          </Field>
          <ErrorBox>
            {error && t('请输入有效的 HEX、RGB 或 HSL 值。', 'Enter a valid HEX, RGB or HSL color.')}
          </ErrorBox>
          <div className="value-list">
            {formats.map(([label, display]) => (
              <div key={label}>
                <small>{label}</small>
                <code>{display}</code>
                <CopyButton value={error ? '' : display} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <strong>{t('同色系参考', 'Related shades')}</strong>
      <div className="shades">
        {[95, 85, 70, 55, 45, 35, 25, 15].map((light) => {
          const swatch = hex(hslToRgb([h, s, light]))
          return (
            <button key={light} onClick={() => select(swatch)}>
              <span style={{ backgroundColor: swatch }} />
              {swatch}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function DailyTools({ id }: { id: ToolId }) {
  if (id === 'qr') return <QrCreator />
  if (id === 'decode-qr') return <QrReader />
  if (id === 'color') return <Color />
  return <Password />
}
