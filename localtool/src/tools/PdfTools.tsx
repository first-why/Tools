import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { ErrorBox, Field, FilePicker, Results, Run, imageAccept, pdfAccept, useJob, useUI } from '../ui'
import { imagesToPdf, mergePdfs, readPdf, splitPdf } from '../pdf'
import type { ToolId } from '../catalog'

export function PdfTools({ id }: { id: ToolId }) {
  const { t } = useUI()
  const job = useJob()
  const [files, setFiles] = useState<File[]>([])
  const [range, setRange] = useState('')
  const [each, setEach] = useState(false)
  const [count, setCount] = useState(0)
  const [error, setError] = useState('')
  const [a4, setA4] = useState(true)
  const split = id === 'split',
    images = id === 'image-pdf'
  const change = (value: File[]) => {
    job.reset()
    setFiles(value)
    setError('')
    setCount(0)
    setRange('')
  }
  useEffect(() => {
    if (!split || !files[0]) return
    let valid = true
    readPdf(files[0], t)
      .then((doc) => {
        if (valid) setCount(doc.getPageCount())
      })
      .catch((e) => {
        if (valid) setError(e.message)
      })
    return () => {
      valid = false
    }
  }, [files, split, t])
  const label = images
    ? t('生成 PDF', 'Create PDF')
    : split
      ? each
        ? t('逐页拆分', 'Split pages')
        : t('提取页面', 'Extract pages')
      : t('合并 PDF', 'Merge PDFs')
  const disabled = split ? !count || (!each && !range.trim()) : files.length < (images ? 1 : 2)
  return (
    <div className="stack">
      <FilePicker
        files={files}
        multiple={!split}
        onChange={change}
        busy={job.busy}
        accept={images ? imageAccept : pdfAccept}
      />
      <ErrorBox>{error}</ErrorBox>
      <fieldset className="stack" disabled={job.busy} onChange={job.reset}>
        {split && (
          <>
            <div className="row checks">
              <label>
                <input type="radio" name="split" checked={!each} onChange={() => setEach(false)} />
                {t('提取为一个 PDF', 'Extract into one PDF')}
              </label>
              <label>
                <input type="radio" name="split" checked={each} onChange={() => setEach(true)} />
                {t('每页拆成一个 PDF', 'One PDF per page')}
              </label>
              {count > 0 && (
                <strong className="success">{t('共 ' + count + ' 页', count + ' page(s)')}</strong>
              )}
            </div>
            {!each && (
              <Field
                label={t('页码范围', 'Pages')}
                hint={t(
                  '页码从 1 开始。用逗号分隔，输出时保留输入顺序。',
                  'Page numbers start at 1. Use commas to list pages in the desired order.',
                )}
              >
                <input
                  placeholder="1, 3-5, 2"
                  value={range}
                  onChange={(e) => setRange(e.target.value)}
                />
              </Field>
            )}
          </>
        )}
        {images && (
          <Field
            label={t('纸张大小', 'Page size')}
            hint={t(
              '每张图片单独一页，透明区域填充为白色，图片长边最大 4096 px。',
              'One image per page. White background, up to 4,096 px on the long side.',
            )}
          >
            <select value={a4 ? 'a4' : 'fit'} onChange={(e) => setA4(e.target.value === 'a4')}>
              <option value="a4">{t('A4 纵向，居中留白', 'A4 portrait with margins')}</option>
              <option value="fit">{t('按图片比例，无边距', 'Fit image without margins')}</option>
            </select>
          </Field>
        )}
        {!split && !images && (
          <small>
            {t(
              '选择至少两份 PDF，用上下箭头调整合并顺序。',
              'Choose at least two PDFs. Use the arrows to reorder files.',
            )}
          </small>
        )}
        {!images && (
          <small>
            {t(
              '仅处理未加密 PDF 的页面内容。表单、书签和电子签名可能无法保留，请保留原件。',
              'Unencrypted pages only. Forms, bookmarks and signatures may not be preserved. Keep your originals.',
            )}
          </small>
        )}
      </fieldset>
      <div className="row">
        <Run
          busy={job.busy}
          disabled={disabled}
          onClick={() =>
            job.run(() =>
              images
                ? imagesToPdf(files, a4, t)
                : split
                  ? splitPdf(files[0], each, range, t)
                  : mergePdfs(files, t),
            )
          }
        >
          <FileText />
          {label}
        </Run>
      </div>
      <Results {...job} />
    </div>
  )
}
