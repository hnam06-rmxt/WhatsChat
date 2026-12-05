import { useEffect, useState } from 'react'
import { api } from './api'

const cache = new Map()

export function clearAvatarCache() {
  for (const pending of cache.values()) pending.then((url) => url && URL.revokeObjectURL(url))
  cache.clear()
}

function loadAvatar(userId, version) {
  const key = `${userId}:${version}`
  if (!cache.has(key)) {
    for (const [old, pending] of cache) {
      if (old.startsWith(`${userId}:`)) {
        cache.delete(old)
        pending.then((url) => url && URL.revokeObjectURL(url))
      }
    }
    cache.set(
      key,
      api
        .avatar(userId)
        .then((blob) => URL.createObjectURL(blob))
        .catch(() => {
          cache.delete(key)
          return null
        }),
    )
  }
  return cache.get(key)
}

export function useAvatarUrl(userId, version) {
  const key = userId && version ? `${userId}:${version}` : null
  const [loaded, setLoaded] = useState({ key: null, url: null })

  useEffect(() => {
    if (!key) return
    let alive = true
    loadAvatar(userId, version).then((url) => alive && setLoaded({ key, url }))
    return () => {
      alive = false
    }
  }, [key, userId, version])

  return key && loaded.key === key ? loaded.url : null
}
