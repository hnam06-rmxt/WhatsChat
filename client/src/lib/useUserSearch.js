import { useEffect, useState } from 'react'
import { api } from './api'

export function useUserSearch(query, exclude = []) {
  const [resolved, setResolved] = useState({ q: '', users: [] })
  const q = query.trim()
  const excludeKey = [].concat(exclude).join(',')

  useEffect(() => {
    if (!q) return
    let alive = true
    const timer = setTimeout(() => {
      api
        .users(q, 0, 20)
        .then((users) => alive && setResolved({ q, users }))
        .catch(() => alive && setResolved({ q, users: [] }))
    }, 300)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [q])

  const skip = new Set(excludeKey.split(',').filter(Boolean).map(Number))
  const fresh = Boolean(q) && resolved.q === q
  return {
    results: fresh ? resolved.users.filter((u) => !skip.has(u.id)) : [],
    loading: Boolean(q) && !fresh,
    active: Boolean(q),
  }
}
