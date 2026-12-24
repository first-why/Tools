import MarkdownIt from 'markdown-it'

const md = new MarkdownIt({ html: false, breaks: true, linkify: false })
md.validateLink = (url) => /^https?:\/\//i.test(url)
// Image URLs must not be fetched, even in exported documents.
md.renderer.rules.image = (tokens, i) => '[ ' + md.utils.escapeHtml(tokens[i].content || 'Image') + ' ]'
md.renderer.rules.link_open = (tokens, i, opts, _env, renderer) => {
  tokens[i].attrSet('rel', 'noreferrer noopener')
  tokens[i].attrSet('target', '_blank')
  return renderer.renderToken(tokens, i, opts)
}
export function renderMarkdown(source: string) {
  return md.render(source)
}

const styles: Record<string, string> = {
  h1: 'font-size:25px;color:#182956;margin:22px 0 12px;line-height:1.5;',
  h2: 'font-size:20px;color:#3349b0;border-left:4px solid #5968ea;padding-left:10px;margin:26px 0 14px;',
  h3: 'font-size:17px;margin:18px 0 10px;color:#3349b0;',
  p: 'margin:12px 0;line-height:1.85;',
  li: 'margin:5px 0;',
  blockquote:
    'border-left:3px solid #bec9f8;background:#f3f6fc;color:#48556d;padding:4px 16px;margin:16px 0;',
  pre: 'padding:12px;background:#f4f6fc;border-radius:8px;white-space:pre-wrap;word-break:break-all;',
  code: 'color:#4251b6;font-family:monospace;background:#f1f4fb;font-size:14px;',
  table: 'border-collapse:collapse;font-size:14px;width:100%;',
  td: 'border:1px solid #d6e0ee;padding:8px;',
  th: 'border:1px solid #d6e0ee;padding:8px;background:#f3f6fc;',
  a: 'color:#4355cc;',
}
export function richText(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  for (const [tag, style] of Object.entries(styles)) {
    doc.querySelectorAll<HTMLElement>(tag).forEach((el) => (el.style.cssText += style))
  }
  return (
    '<section style="font-family:system-ui,sans-serif;line-height:1.85;color:#29344b;overflow-wrap:anywhere;font-size:16px">' +
    doc.body.innerHTML +
    '</section>'
  )
}
