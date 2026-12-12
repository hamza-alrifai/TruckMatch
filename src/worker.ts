import { readBook, exportBook } from './excel'
self.onmessage = async ({ data }) => {
  try {
    if (data.action === 'load') {
      const buffer = await (data.file as File).arrayBuffer()
      const digest = await crypto.subtle.digest('SHA-256', buffer)
      self.postMessage({
        sheets: readBook(buffer, data.file.name),
        fingerprint: Array.from(new Uint8Array(digest)).join('.'),
      })
    } else {
      const bytes = exportBook(data.session, data.summary, data.lines, data.target)
      self.postMessage(bytes, { transfer: [bytes] })
    }
  } catch {
    self.postMessage({ error: true })
  }
}
