import { useEffect, useState } from 'react'
import { api, errorMessage } from './api'

const LIMIT = 20

export function useUserSearch(query, excludeId, { browse = false, enabled = true } = {}) {
  const [resolved, setResolved] = useState(null)
  const [selection, setSelection] = useState({ q: '', page: 0, retry: 0 })
  const q = query.trim()
  const active = enabled && (Boolean(q) || browse)
  const page = selection.q === q ? selection.page : 0
  const retry = selection.q === q ? selection.retry : 0

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      api.searchUsers(q, page, LIMIT, controller.signal).then((users) => {
        if (controller.signal.aborted) return
        setResolved((previous) => ({
          q, page, retry, more: users.length === LIMIT,
          users: page && previous?.q === q
            ? [...new Map([...previous.users, ...users].map((user) => [user.id, user])).values()]
            : users,
        }))
      }).catch((error) => {
        if (!controller.signal.aborted) setResolved((previous) => ({
          q, page, retry, users: previous?.q === q ? previous.users : [], error: errorMessage(error),
        }))
      })
    }, q ? 220 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [active, q, page, retry])

  const matched = resolved?.q === q ? resolved : null
  const fresh = matched?.page === page && matched.retry === retry
  return {
    active,
    results: active ? (matched?.users ?? []).filter((user) => user.id !== excludeId) : [],
    loading: active && !fresh,
    error: active && fresh ? matched.error : '',
    more: active && fresh && matched.more,
    loadMore: () => setSelection({ q, page: page + 1, retry }),
    retry: () => setSelection({ q, page, retry: retry + 1 }),
  }
}
