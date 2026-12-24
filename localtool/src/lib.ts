export function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 ** 2).toFixed(2) + ' MB'
}

export function baseName(file: string) {
  return file.replace(/\.[^.]+$/, '') || 'file'
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export function saveText(text: string, name: string, type = 'text/plain') {
  saveFile(new Blob([text], { type: type + ';charset=utf-8' }), name)
}

export function toBytes(bytes: Uint8Array) {
  return new Uint8Array(bytes).buffer
}

export function uniqueNames(names: string[]) {
  const used = new Set<string>()
  return names.map((raw) => {
    const name = raw.replace(/[\\/:*?"<>|]/g, '_')
    const dot = name.lastIndexOf('.')
    const stem = dot > 0 ? name.slice(0, dot) : name
    const suffix = dot > 0 ? name.slice(dot) : ''
    let current = name
    for (let i = 2; used.has(current.toLowerCase()); i++) current = stem + '-' + i + suffix
    used.add(current.toLowerCase())
    return current
  })
}

export function move<T>(items: T[], from: number, to: number) {
  if (to < 0 || to >= items.length) return items
  const list = [...items]
  list.splice(to, 0, ...list.splice(from, 1))
  return list
}
