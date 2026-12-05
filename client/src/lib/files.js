import { useEffect, useState } from 'react'
import { api } from './api'

export const MAX_FILE_BYTES = 10 * 1024 * 1024
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp)$/i
const cache = new Map()

export function isImageName(name = '') {
  return IMAGE_EXT.test(name)
}

export function formatSize(bytes) {
  if (bytes == null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

function loadAttachment(conversationId, messageId) {
  const key = `${conversationId}:${messageId}`
  if (!cache.has(key)) {
    cache.set(
      key,
      api.attachment(conversationId, messageId).then(
        (blob) => URL.createObjectURL(blob),
        (err) => {
          cache.delete(key)
          throw err
        },
      ),
    )
  }
  return cache.get(key)
}

export function clearAttachmentCache() {
  for (const pending of cache.values()) pending.then((url) => URL.revokeObjectURL(url), () => {})
  cache.clear()
}

export async function downloadAttachment(conversationId, messageId, fileName) {
  const cached = cache.get(`${conversationId}:${messageId}`)
  const url = cached ? await cached : URL.createObjectURL(await api.attachment(conversationId, messageId))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName || 'tep-dinh-kem'
  document.body.appendChild(a)
  a.click()
  a.remove()
  if (!cached) setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function useAttachmentUrl(conversationId, messageId, enabled) {
  const key = enabled ? `${conversationId}:${messageId}` : null
  const [loaded, setLoaded] = useState({ key: null, url: null, failed: false })

  useEffect(() => {
    if (!key) return
    let alive = true
    loadAttachment(conversationId, messageId).then(
      (url) => alive && setLoaded({ key, url, failed: false }),
      () => alive && setLoaded({ key, url: null, failed: true }),
    )
    return () => {
      alive = false
    }
  }, [key, conversationId, messageId])

  return loaded.key === key ? loaded : { url: null, failed: false }
}
