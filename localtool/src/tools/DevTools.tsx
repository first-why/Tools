import { useEffect, useState } from 'react'
import { ArrowLeftRight, Clock3, Download } from 'lucide-react'
import { formatJson, encodeBytes, decodeBytes, dateInputValue, parseTimestamp } from '../logic'
import { saveFile, saveText, toBytes } from '../lib'
import { useUI, TextArea, ErrorBox, Field, CopyButton, FilePicker, Run } from '../ui'
import type { ToolId } from '../catalog'

function Json() {
  const { t } = useUI()
  const [indent, setIndent] = useState(2)
  const [source, setSource] = useState('')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  function change(text: string) {
    setSource(text)
    setResult('')
    setError('')
  }
  function apply(spaces: number) {
    try {
      setResult(formatJson(source, spaces))
      setError('')
    } catch (e) {
      setError(
        t('请检查 JSON 语法或嵌套层数。', 'Check syntax and nesting depth.') +
          ' ' +
          (e as Error).message,
      )
      setResult('')
    }
  }
  return (
    <div className="stack">
      <div className="row">
        <select
          aria-label={t('缩进', 'Indent')}
          value={indent}
          onChange={(e) => {
            setIndent(+e.target.value)
            if (result) apply(+e.target.value)
          }}
        >
          {[2, 4].map((n) => (
            <option value={n} key={n}>
              {n}
              {t(' 个空格', ' spaces')}
            </option>
          ))}
        </select>
        <Run disabled={!source.trim()} onClick={() => apply(indent)}>
          {t('格式化', 'Format')}
        </Run>
        <button className="btn" disabled={!source.trim()} onClick={() => apply(0)}>
          {t('压缩', 'Minify')}
        </button>
        {!source && (
          <button
            className="link"
            onClick={() =>
              change(
                '{"name":"LocalTool","id":90071992547409913,"offline":true,"formats":["PNG","PDF"]}',
              )
            }
          >
            {t('载入示例', 'Try example')}
          </button>
        )}
      </div>
      <div className="cols">
        <TextArea
          rows={15}
          code
          label={t('JSON 输入', 'Input JSON')}
          placeholder='{"key": "value"}'
          value={source}
          set={change}
          extra={
            <button className="link muted" onClick={() => change('')}>
              {t('清空', 'Clear')}
            </button>
          }
        />
        <TextArea
          rows={15}
          code
          label={t('处理结果', 'Result')}
          value={result}
          extra={<CopyButton value={result} />}
        />
      </div>
      <ErrorBox>{error}</ErrorBox>
      {result && (
        <div className="row space">
          <span className="success">{t('JSON 校验通过', 'Valid JSON')}</span>
          <button className="btn" onClick={() => saveText(result, 'result.json', 'application/json')}>
            <Download />
            {t('下载 JSON', 'Download JSON')}
          </button>
        </div>
      )}
    </div>
  )
}

function Time() {
  const { t } = useUI()
  const [now, setNow] = useState(Date.now)
  const [timestamp, setStamp] = useState(String(now))
  const [unit, setUnit] = useState('auto')
  const [local, setLocal] = useState(dateInputValue(new Date(now)))
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  function loadStamp(raw: string, as: string) {
    setStamp(raw)
    setLocal(dateInputValue(new Date(parseTimestamp(raw, as))))
  }
  function loadLocal(value: string) {
    setLocal(value)
    const ms = new Date(value).getTime()
    if (!Number.isFinite(ms)) {
      setStamp('')
      return
    }
    setStamp(String(unit === 's' ? ms / 1000 : ms))
    if (unit === 'auto') setUnit('ms')
  }
  // A local wall time can occur twice when a daylight-saving shift ends.
  // Keep the original Unix time as the source of truth in that case.
  const date = new Date(parseTimestamp(timestamp, unit))
  const valid = Number.isFinite(date.getTime()) && !!local
  const sec = String(Math.floor(now / 1000))
  return (
    <div className="stack">
      <div className="banner row space">
        <div className="row">
          <Clock3 />
          <strong>{t('当前时间戳（秒）', 'Now (seconds)')}</strong>
          <span className="mono">{sec}</span>
        </div>
        <div className="row">
          <CopyButton value={sec} />
          <button className="btn" onClick={() => loadStamp(unit === 's' ? sec : String(now), unit)}>
            {t('使用当前时间', 'Use now')}
          </button>
        </div>
      </div>
      <div className="cols">
        <Field label={t('Unix 时间戳', 'Unix timestamp')}>
          <input
            type="text"
            className="mono"
            value={timestamp}
            onChange={(e) => loadStamp(e.target.value, unit)}
          />
        </Field>
        <Field label={t('单位', 'Unit')}>
          <select
            value={unit}
            onChange={(e) => {
              setUnit(e.target.value)
              loadStamp(timestamp, e.target.value)
            }}
          >
            <option value="auto">
              {t('自动识别（10 位及以下为秒）', 'Auto (up to 10 digits as seconds)')}
            </option>
            <option value="s">{t('秒', 'Seconds')}</option>
            <option value="ms">{t('毫秒', 'Milliseconds')}</option>
          </select>
        </Field>
      </div>
      <Field
        label={t('本地时间', 'Local time') + ' · ' + Intl.DateTimeFormat().resolvedOptions().timeZone}
      >
        <input
          type="datetime-local"
          step="0.001"
          value={local}
          onChange={(e) => loadLocal(e.target.value)}
        />
      </Field>
      {valid ? (
        <div className="value-list">
          {[
            [t('本地时间', 'Local time'), dateInputValue(date).replace('T', ' ')],
            ['UTC', date.toISOString()],
            [t('秒', 'Seconds'), String(Math.floor(date.getTime() / 1000))],
            [t('毫秒', 'Milliseconds'), String(date.getTime())],
          ].map(([label, result]) => (
            <div key={label}>
              <small>{label}</small>
              <code>{result}</code>
              <CopyButton value={result} />
            </div>
          ))}
        </div>
      ) : (
        <ErrorBox>{t('请输入有效的时间戳或日期。', 'Enter a valid timestamp or date.')}</ErrorBox>
      )}
    </div>
  )
}

function Codec({ base64 }: { base64: boolean }) {
  const { t } = useUI()
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [error, setError] = useState('')
  const [whole, setWhole] = useState(false)
  const [mode, setMode] = useState('text')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  function update(text: string) {
    setInput(text)
    setError('')
    setOutput('')
  }
  async function convert(encode: boolean) {
    setOutput('')
    setError('')
    try {
      if (!base64) {
        if (whole) setOutput(encode ? encodeURI(input) : decodeURI(input))
        else setOutput(encode ? encodeURIComponent(input) : decodeURIComponent(input))
      } else if (mode === 'file') {
        const file = files[0]
        if (file.size > 5 * 1024 * 1024) {
          setError(t('请选择 5 MB 以内的文件。', 'Choose a file up to 5 MB.'))
          return
        }
        setBusy(true)
        setOutput(encodeBytes(new Uint8Array(await file.arrayBuffer())))
      } else if (mode === 'binary') {
        const bytes = decodeBytes(input)
        saveFile(new Blob([toBytes(bytes)], { type: 'application/octet-stream' }), 'decoded.bin')
      } else {
        setOutput(
          encode
            ? encodeBytes(new TextEncoder().encode(input))
            : new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(decodeBytes(input)),
        )
      }
    } catch {
      setError(
        base64
          ? t(
              '请检查 Base64 或 UTF-8 编码。二进制内容请使用“还原为文件”。',
              'Invalid Base64 or UTF-8. Use “Decode to file” for binary data.',
            )
          : t(
              '网址编码无效，请检查百分号和 UTF-8 序列。',
              'Invalid URL encoding. Check percent escapes and UTF-8.',
            ),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="stack">
      <div className="row">
        {base64 ? (
          <select
            aria-label={t('转换类型', 'Conversion')}
            disabled={busy}
            value={mode}
            onChange={(e) => {
              setMode(e.target.value)
              setOutput('')
              setError('')
            }}
          >
            <option value="text">{t('UTF-8 文本', 'UTF-8 text')}</option>
            <option value="file">{t('文件转 Base64', 'File to Base64')}</option>
            <option value="binary">{t('还原为文件', 'Decode to file')}</option>
          </select>
        ) : (
          <select
            aria-label={t('编码范围', 'URL scope')}
            value={whole ? 'whole' : 'part'}
            onChange={(e) => {
              setWhole(e.target.value === 'whole')
              update(input)
            }}
          >
            <option value="part">
              {t('参数值（encodeURIComponent）', 'Component (encodeURIComponent)')}
            </option>
            <option value="whole">{t('完整网址（encodeURI）', 'Full URL (encodeURI)')}</option>
          </select>
        )}
        {mode !== 'binary' && (
          <Run
            busy={busy}
            disabled={mode === 'file' ? !files.length : !input}
            onClick={() => convert(true)}
          >
            {t('编码', 'Encode')}
          </Run>
        )}
        {mode !== 'file' && (
          <button
            className={'btn ' + (mode === 'binary' ? 'primary' : '')}
            disabled={!input}
            onClick={() => convert(false)}
          >
            {mode === 'binary' ? t('解码并下载', 'Decode & download') : t('解码', 'Decode')}
          </button>
        )}
        {mode === 'text' && (
          <button
            className="btn"
            disabled={!output}
            onClick={() => {
              update(output)
              setOutput(input)
            }}
          >
            <ArrowLeftRight />
            {t('交换', 'Swap')}
          </button>
        )}
      </div>
      <div className={mode === 'binary' ? '' : 'cols'}>
        {mode === 'file' ? (
          <FilePicker
            busy={busy}
            files={files}
            onChange={(f) => {
              setFiles(f)
              setError('')
              setOutput('')
            }}
            accept=""
          >
            {t('文件不超过 5 MB', 'Files up to 5 MB')}
          </FilePicker>
        ) : (
          <TextArea
            code
            label={t('输入', 'Input')}
            value={input}
            set={update}
            extra={
              <button className="link muted" onClick={() => update('')}>
                {t('清空', 'Clear')}
              </button>
            }
          />
        )}
        {mode !== 'binary' && (
          <TextArea
            code
            label={t('结果', 'Output')}
            value={output}
            extra={<CopyButton value={output} />}
          />
        )}
      </div>
      {mode === 'binary' && (
        <small>
          {t(
            '支持粘贴 Base64 或 Data URL，下载后请根据原文件类型修改 .bin 扩展名。',
            'Paste Base64 or a Data URL. Rename the .bin file to its original extension.',
          )}
        </small>
      )}
      <ErrorBox>{error}</ErrorBox>
    </div>
  )
}

export function DevTools({ id }: { id: ToolId }) {
  if (id === 'json') return <Json />
  if (id === 'time') return <Time />
  return <Codec base64={id === 'base64'} />
}
