import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Archive,
  Check,
  Copy,
  Download,
  FileText,
  ImagePlus,
  LoaderCircle,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { zipSync } from 'fflate'
import { fileSize, move, saveFile, toBytes, uniqueNames } from './lib'

export type Translator = (zh: string, en: string) => string
export const AppContext = createContext<{ t: Translator; notify: (message: string) => void }>({
  t: (zh) => zh,
  notify: () => {},
})
export const useUI = () => useContext(AppContext)

export function usePref<T>(key: string, fallback: T) {
  const storageKey = 'LocalTool:' + key
  const [state, set] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw === null) return fallback
      const value = JSON.parse(raw)
      if (Array.isArray(fallback))
        return Array.isArray(value) ? value.filter((i) => typeof i === 'string') : fallback
      return typeof value === typeof fallback ? value : fallback
    } catch {
      return fallback
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state))
    } catch {
      /* Private browsing may disable storage. */
    }
  }, [state, storageKey])
  return [state, set] as const
}

export function Field({
  label,
  children,
  hint,
}: {
  label: ReactNode
  children: ReactNode
  hint?: ReactNode
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

export function ErrorBox({ children }: { children?: ReactNode }) {
  if (!children) return null
  return (
    <div className="error-box" role="alert">
      {children}
    </div>
  )
}

export function Run({
  busy,
  disabled,
  onClick,
  children,
}: {
  busy?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  const { t } = useUI()
  return (
    <button className="btn primary" disabled={disabled || busy} onClick={onClick}>
      {busy ? (
        <>
          <LoaderCircle className="spin" />
          {t('处理中…', 'Working…')}
        </>
      ) : (
        children
      )}
    </button>
  )
}

export function CopyButton({
  value,
  label,
  html,
  primary = false,
}: {
  value: string
  label?: string
  html?: string
  primary?: boolean
}) {
  const { t, notify } = useUI()
  const [done, setDone] = useState(false)
  const timer = useRef<number>(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = async () => {
    try {
      if (html) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([value], { type: 'text/plain' }),
            'text/html': new Blob([html], { type: 'text/html' }),
          }),
        ])
      } else await navigator.clipboard.writeText(value)
    } catch {
      // Older file:// contexts may not offer the asynchronous clipboard API.
      const listener = (e: ClipboardEvent) => {
        e.preventDefault()
        if (html) e.clipboardData?.setData('text/html', html)
        e.clipboardData?.setData('text/plain', value)
      }
      document.addEventListener('copy', listener)
      let ok = false
      try {
        ok = document.execCommand('copy')
      } catch {
        /* use manual copy hint */
      } finally {
        document.removeEventListener('copy', listener)
      }
      if (!ok) {
        notify(t('浏览器未允许复制，请选中内容手动复制。', 'Select the content and copy manually.'))
        return
      }
    }
    setDone(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setDone(false), 1600)
  }
  return (
    <button className={'btn ' + (primary ? 'primary' : '')} disabled={!value} onClick={copy}>
      {done ? <Check /> : <Copy />}
      {done ? t('已复制', 'Copied') : label || t('复制', 'Copy')}
    </button>
  )
}

export function useUrl(blob?: Blob) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!blob) {
      setSrc('')
      return
    }
    const url = URL.createObjectURL(blob)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return src
}

export function Thumb({ blob }: { blob: Blob }) {
  const src = useUrl(blob)
  return <img loading="lazy" className="thumb" src={src || undefined} alt="" />
}

export const imageAccept = 'image/png,image/jpeg,image/webp,image/bmp,image/avif'
export const pdfAccept = 'application/pdf,.pdf'
export function FilePicker({
  files,
  onChange,
  accept = imageAccept,
  multiple = false,
  busy = false,
  children,
  limit = 100,
}: {
  files: File[]
  onChange: (files: File[]) => void
  accept?: string
  multiple?: boolean
  busy?: boolean
  children?: ReactNode
  limit?: number
}) {
  const { t, notify } = useUI()
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const add = (newFiles: File[]) => {
    if (busy || !newFiles.length) return
    const allowed = accept.split(',')
    const matches = newFiles.filter(
      (f) =>
        !accept ||
        allowed.includes(f.type) ||
        allowed.some((s) => s.startsWith('.') && f.name.toLowerCase().endsWith(s)) ||
        (accept === imageAccept && !f.type && /\.(png|jpe?g|webp|bmp|avif)$/i.test(f.name)),
    )
    if (matches.length !== newFiles.length)
      notify(t('已跳过不支持的文件格式。', 'Skipped unsupported file types.'))
    if (!matches.length) return
    if (!multiple) {
      onChange(matches.slice(0, 1))
      return
    }
    if (files.length + matches.length > limit) {
      notify(t('一次最多选择 ' + limit + ' 个文件。', 'Select up to ' + limit + ' files at a time.'))
      return
    }
    onChange([...files, ...matches])
  }
  useEffect(() => {
    if (accept !== imageAccept) return
    function paste(e: ClipboardEvent) {
      if (
        e.clipboardData?.files.length &&
        input.current &&
        !input.current.closest('[hidden], dialog:not([open])') &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        add(Array.from(e.clipboardData.files))
      }
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  })
  const isImage = accept === imageAccept
  const Icon = isImage ? ImagePlus : UploadCloud
  const select = () => input.current?.click()
  const reorder = multiple && files.length > 1
  return (
    <div
      className="picker"
      onDragOver={(e) => {
        e.preventDefault()
        if (!busy) setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        add(Array.from(e.dataTransfer.files))
      }}
    >
      <input
        aria-label={t('选择文件', 'Choose files')}
        hidden
        type="file"
        ref={input}
        disabled={busy}
        multiple={multiple}
        accept={accept}
        onChange={(e) => {
          add(Array.from(e.target.files || []))
          e.target.value = ''
        }}
      />
      {!files.length ? (
        <button disabled={busy} className={'dropzone ' + (drag ? 'over' : '')} onClick={select}>
          <span className="drop-icon">
            <Icon size={30} />
          </span>
          <strong>{t('点击选择文件，或拖放到这里', 'Choose files or drop them here')}</strong>
          <small>
            {children ||
              (isImage
                ? t(
                    '支持 JPG、PNG、WebP、BMP、AVIF，也可粘贴图片',
                    'JPG, PNG, WebP, BMP, AVIF or paste an image',
                  )
                : t('支持未加密的 PDF 文件', 'Unencrypted PDF files'))}
          </small>
        </button>
      ) : (
        <div className={'chosen ' + (drag ? 'over' : '')}>
          <div className="row space">
            <strong>
              {t('已选择 ' + files.length + ' 个文件', files.length + ' file(s) selected')}
            </strong>
            <div className="row">
              <button className="link" disabled={busy} onClick={select}>
                <Plus />
                {multiple ? t('添加', 'Add') : t('更换', 'Replace')}
              </button>
              <button disabled={busy} className="link muted" onClick={() => onChange([])}>
                <Trash2 />
                {t('清空', 'Clear')}
              </button>
            </div>
          </div>
          <div className="file-list">
            {files.map((file, index) => (
              <div className="file" key={index}>
                {isImage ? <Thumb blob={file} /> : <FileText className="muted" size={21} />}
                <div className="file-info">
                  <span title={file.name}>{file.name}</span>
                  <small>{fileSize(file.size)}</small>
                </div>
                {reorder && (
                  <>
                    <button
                      className="icon-btn"
                      title={t('上移', 'Move up')}
                      disabled={busy || index === 0}
                      onClick={() => onChange(move(files, index, index - 1))}
                    >
                      <ArrowUp />
                    </button>
                    <button
                      className="icon-btn"
                      title={t('下移', 'Move down')}
                      disabled={busy || index === files.length - 1}
                      onClick={() => onChange(move(files, index, index + 1))}
                    >
                      <ArrowDown />
                    </button>
                  </>
                )}
                {multiple && (
                  <button
                    className="icon-btn"
                    title={t('移除', 'Remove')}
                    disabled={busy}
                    onClick={() => onChange(files.filter((_, i) => i !== index))}
                  >
                    <X />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export type Output = { name: string; blob: Blob; info?: string }
export function useJob() {
  const { t } = useUI()
  const [results, setResults] = useState<Output[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const reset = () => {
    setError('')
    setResults([])
  }
  async function run(job: () => Promise<Output[]>) {
    reset()
    setBusy(true)
    try {
      const output = await job()
      const names = uniqueNames(output.map((it) => it.name))
      setResults(output.map((it, i) => ({ ...it, name: names[i] })))
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('处理失败，请检查输入。', 'Could not process the input.'),
      )
    } finally {
      setBusy(false)
    }
  }
  return { results, error, busy, reset, run }
}

export function Results({ results, error }: Pick<ReturnType<typeof useJob>, 'results' | 'error'>) {
  const { t, notify } = useUI()
  const [busy, setBusy] = useState(false)
  const zip = async () => {
    setBusy(true)
    try {
      const entries: Record<string, Uint8Array> = Object.create(null)
      for (const result of results)
        entries[result.name] = new Uint8Array(await result.blob.arrayBuffer())
      const blob = new Blob([toBytes(zipSync(entries, { level: 0 }))], { type: 'application/zip' })
      saveFile(blob, 'LocalTool.zip')
    } catch {
      notify(t('打包失败，请逐个下载。', 'Cannot create ZIP. Download files separately.'))
    } finally {
      setBusy(false)
    }
  }
  if (error) return <ErrorBox>{error}</ErrorBox>
  if (!results.length) return null
  return (
    <section className="outputs" aria-live="polite">
      <div className="row space">
        <strong className="success">
          <Check />
          {t('处理完成', 'Ready')} · {results.length}
        </strong>
        {results.length > 1 && (
          <Run busy={busy} onClick={zip}>
            <Archive />
            {t('打包下载 ZIP', 'Download ZIP')}
          </Run>
        )}
      </div>
      <div className="file-list">
        {results.map((item) => (
          <div className="file" key={item.name}>
            {item.blob.type.startsWith('image/') ? (
              <Thumb blob={item.blob} />
            ) : (
              <FileText className="muted" />
            )}
            <div className="file-info">
              <span title={item.name}>{item.name}</span>
              <small>
                {fileSize(item.blob.size)}
                {item.info && ' · ' + item.info}
              </small>
            </div>
            <button
              className={'btn ' + (results.length === 1 ? 'primary' : '')}
              onClick={() => saveFile(item.blob, item.name)}
            >
              <Download />
              {t('下载', 'Download')}
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}

export function TextArea({
  label,
  value,
  set,
  extra,
  placeholder = '',
  code = false,
  rows = 11,
}: {
  label: string
  value: string
  set?: (s: string) => void
  extra?: ReactNode
  placeholder?: string
  code?: boolean
  rows?: number
}) {
  const id = useId()
  return (
    <div className="editor">
      <div className="row space">
        <label htmlFor={id}>{label}</label>
        {extra}
      </div>
      <textarea
        id={id}
        className={code ? 'mono' : ''}
        readOnly={!set}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        placeholder={placeholder}
        value={value}
        rows={rows}
        onChange={(e) => set?.(e.target.value)}
      />
    </div>
  )
}
