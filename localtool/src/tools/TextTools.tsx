import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { diffLines } from 'diff'
import { Download, FolderOpen } from 'lucide-react'
import { CopyButton, TextArea, ErrorBox, useUI } from '../ui'
import { saveText } from '../lib'
import { dedupe, textStats } from '../logic'
import { renderMarkdown, richText } from '../markdown'
import type { ToolId } from '../catalog'

function Clear({ reset }: { reset: () => void }) {
  const { t } = useUI()
  return (
    <button className="link muted" onClick={reset}>
      {t('清空', 'Clear')}
    </button>
  )
}

function MarkdownEditor() {
  const { t } = useUI()
  const [text, set] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  async function load(file?: File) {
    if (!file) return
    setError('')
    if (file.size > 1200000) {
      setError(
        t('文件过大，请导入 30 万字符以内的文稿。', 'Choose a document up to 300,000 characters.'),
      )
      return
    }
    setLoading(true)
    try {
      const value = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      if (value.length > 300000)
        setError(t('文稿请控制在 30 万字符以内。', 'Use up to 300,000 characters.'))
      else set(value)
    } catch {
      setError(
        t('请用 UTF-8 编码的 Markdown 或纯文本文件。', 'Choose a UTF-8 Markdown or plain text file.'),
      )
    } finally {
      setLoading(false)
    }
  }
  const sample = t(
    '# 我的第一篇文章\n\n把 **想法** 变成清晰的文字。\n\n## 今天的清单\n\n- 插入小标题\n- 核对排版\n- 复制富文本\n\n> 内容仅在本机处理。',
    '# My first article\n\nWrite with **Markdown**.\n\n## Checklist\n\n- Add headings\n- Check the preview\n- Copy the result\n\n> Processed on this device.',
  )
  const [preview, rich] = useMemo(() => {
    if (!text || text.length > 300000) return ['', '']
    const html = renderMarkdown(text)
    return [html, richText(html)]
  }, [text])
  const exportPage = () =>
    saveText(
      '<!doctype html><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LocalTool</title><main style="max-width:760px;margin:32px auto;padding:0 16px">' +
        rich +
        '</main>',
      'article.html',
      'text/html',
    )
  return (
    <div className="stack">
      <div className="row space">
        <div className="row">
          {!text ? (
            <>
              <input
                hidden
                ref={fileInput}
                type="file"
                accept=".md,.markdown,.txt"
                onChange={(e) => {
                  void load(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <button className="btn" disabled={loading} onClick={() => fileInput.current?.click()}>
                <FolderOpen />
                {t('打开文稿', 'Open file')}
              </button>
              <button
                className="btn"
                disabled={loading}
                onClick={() => {
                  setError('')
                  set(sample)
                }}
              >
                {t('载入示例', 'Try example')}
              </button>
            </>
          ) : (
            <>
              <button
                className="btn"
                disabled={!text}
                onClick={() => saveText(text, 'article.md', 'text/markdown')}
              >
                <Download />
                .md
              </button>
              <button className="btn" disabled={!preview} onClick={exportPage}>
                <Download />
                HTML
              </button>
            </>
          )}
        </div>
        <CopyButton
          primary
          value={preview ? text : ''}
          html={rich}
          label={t('复制富文本', 'Copy rich text')}
        />
      </div>
      <div className="cols">
        <TextArea
          rows={18}
          code
          label="Markdown"
          value={text}
          set={
            loading
              ? undefined
              : (value) => {
                  setError('')
                  set(value)
                }
          }
          placeholder={t('# 标题\n\n在这里开始写作…', '# Heading\n\nStart writing…')}
          extra={<Clear reset={() => set('')} />}
        />
        <div className="editor">
          <div className="row space">
            <strong>{t('实时预览', 'Preview')}</strong>
            <CopyButton value={rich} label={t('复制 HTML', 'Copy HTML')} />
          </div>
          <div className="preview prose" onClick={(e) => e.preventDefault()}>
            {preview ? (
              <div dangerouslySetInnerHTML={{ __html: preview }} />
            ) : (
              <small>{t('排版效果将在这里显示', 'Preview your formatting here')}</small>
            )}
          </div>
        </div>
      </div>
      <ErrorBox>{error}</ErrorBox>
      <ErrorBox>
        {text.length > 300000 &&
          t('请将文章分成 30 万个字符以内的段落。', 'Preview supports up to 300,000 characters.')}
      </ErrorBox>
      <small>
        {t(
          '可将富文本粘贴到公众号编辑器。图片只显示说明文字，预览链接不跳转。离开前请保存 .md 文件。',
          'Paste rich text into your editor. Images show alt text and links are inactive. Save your .md file before leaving.',
        )}
      </small>
    </div>
  )
}

function UniqueLines() {
  const { t } = useUI()
  const [text, set] = useState('')
  const [trim, setTrim] = useState(true)
  const [blank, setBlank] = useState(true)
  const [ignore, setIgnore] = useState(false)
  const { result, count, removed } = useMemo(
    () => dedupe(text, trim, ignore, blank),
    [text, trim, ignore, blank],
  )
  return (
    <div className="stack">
      <div className="row checks">
        <label>
          <input type="checkbox" checked={trim} onChange={(e) => setTrim(e.target.checked)} />
          {t('去除首尾空格', 'Trim spaces')}
        </label>
        <label>
          <input type="checkbox" checked={blank} onChange={(e) => setBlank(e.target.checked)} />
          {t('删除空行', 'Skip blank lines')}
        </label>
        <label>
          <input type="checkbox" checked={ignore} onChange={(e) => setIgnore(e.target.checked)} />
          {t('忽略大小写', 'Ignore case')}
        </label>
      </div>
      <div className="cols">
        <TextArea
          label={t('原始文本', 'Original text')}
          value={text}
          set={set}
          placeholder={t('每行一条，粘贴后自动去重', 'One item per line')}
          extra={<Clear reset={() => set('')} />}
        />
        <TextArea
          label={t('去重结果', 'Unique lines')}
          value={result}
          extra={<CopyButton value={result} />}
        />
      </div>
      <div className="row space">
        <span>
          {t(
            '保留 ' + count + ' 行，移除 ' + removed + ' 行',
            count + ' kept · ' + removed + ' removed',
          )}
        </span>
        <button className="btn" disabled={!result} onClick={() => saveText(result, 'unique.txt')}>
          <Download />
          {t('保存文本', 'Save text')}
        </button>
      </div>
    </div>
  )
}

function Compare() {
  const { t } = useUI()
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const [ignore, setIgnore] = useState(false)
  const a = useDeferredValue(left),
    b = useDeferredValue(right)
  const changes = useMemo(
    () =>
      a.length + b.length > 1000000
        ? undefined
        : diffLines(a, b, { ignoreWhitespace: ignore, timeout: 650, ignoreNewlineAtEof: true }),
    [a, b, ignore],
  )
  const added = changes?.reduce((sum, c) => sum + (c.added ? c.count : 0), 0)
  const removed = changes?.reduce((sum, c) => sum + (c.removed ? c.count : 0), 0)
  return (
    <div className="stack">
      <div className="row space">
        <label>
          <input type="checkbox" checked={ignore} onChange={(e) => setIgnore(e.target.checked)} />
          {t('忽略行首尾空白', 'Ignore surrounding spaces')}
        </label>
        <Clear
          reset={() => {
            setLeft('')
            setRight('')
          }}
        />
      </div>
      <div className="cols">
        <TextArea
          rows={8}
          label={t('原始文本', 'Original')}
          value={left}
          set={setLeft}
          placeholder={t('粘贴原稿…', 'Original text…')}
        />
        <TextArea
          rows={8}
          label={t('修改后文本', 'Revision')}
          value={right}
          set={setRight}
          placeholder={t('粘贴新版…', 'Revised text…')}
        />
      </div>
      {!changes ? (
        <ErrorBox>
          {t('文本过长或差异太多，请分段比较。', 'Too many changes. Compare smaller sections.')}
        </ErrorBox>
      ) : (
        (a || b) && (
          <>
            <div className="row">
              <strong>{t('对比结果', 'Changes')}</strong>
              {!added && !removed ? (
                t('两段文本一致', 'Identical')
              ) : (
                <>
                  <span className="success">
                    {t('新增', 'Added')} +{added}
                  </span>
                  <span className="danger">
                    {t('删除', 'Removed')} −{removed}
                  </span>
                </>
              )}
            </div>
            <div className="diff-view mono">
              {changes.map((part, i) => (
                <div key={i} className={part.added ? 'added' : part.removed ? 'removed' : ''}>
                  <span>{part.added ? '+' : part.removed ? '−' : ' '}</span>
                  <pre>{part.value}</pre>
                </div>
              ))}
            </div>
          </>
        )
      )}
    </div>
  )
}

function Count() {
  const { t } = useUI()
  const [text, set] = useState('')
  const value = useDeferredValue(text)
  const stats = useMemo(() => textStats(value), [value])
  const labels = [
    t('字符总数', 'Characters'),
    t('汉字', 'Han characters'),
    t('英文单词', 'English words'),
    t('数字', 'Digits'),
    t('行数', 'Lines'),
    t('UTF-8 字节', 'UTF-8 bytes'),
  ]
  return (
    <div className="stack">
      <div className="stats">
        {labels.map((item, i) => (
          <div key={item}>
            <small>{item}</small>
            <strong>{stats[i].toLocaleString()}</strong>
          </div>
        ))}
      </div>
      <TextArea
        rows={12}
        label={t('输入文本', 'Text')}
        value={text}
        set={set}
        placeholder={t('输入或粘贴内容，实时统计字数…', 'Type or paste your text…')}
        extra={<Clear reset={() => set('')} />}
      />
      <small>
        {t(
          '总字符数包含空格、标点和换行。英文单词按连续英文字母统计，允许词内连字符和撇号。',
          'Character count includes whitespace. Words count English letters, including internal hyphens and apostrophes.',
        )}
      </small>
    </div>
  )
}

export function TextTools({ id }: { id: ToolId }) {
  if (id === 'markdown') return <MarkdownEditor />
  if (id === 'dedupe') return <UniqueLines />
  if (id === 'diff') return <Compare />
  return <Count />
}
