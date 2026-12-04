import { useEffect, useState } from 'react'
import { api } from './api'

export function useUserSearch(query, excludeId) {
  const [resolved, setResolved] = useState({ q: '', users: [] })
  const q = query.trim()

  useEffect(() => {
    if (!q) return
    let alive = true
    const timer = setTimeout(() => {
      api
        .searchUsers(q)
        .then((users) => alive && setResolved({ q, users: users.filter((u) => u.id !== excludeId) }))
        .catch(() => alive && setResolved({ q, users: [] }))
    }, 300)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [q, excludeId])

  const fresh = Boolean(q) && resolved.q === q
  return { results: fresh ? resolved.users : [], loading: Boolean(q) && !fresh, active: Boolean(q) }
}
