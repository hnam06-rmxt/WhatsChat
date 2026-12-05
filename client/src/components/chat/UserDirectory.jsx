import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import { useUsers } from '@/lib/users-context'
import { cn } from '@/lib/utils'
import UserAvatar from './UserAvatar'

const PAGE_SIZE = 20

export default function UserDirectory({ query, meId, onOpenDirect }) {
  const users = useUsers()
  const upsert = users?.upsert
  const q = query.trim()
  const [list, setList] = useState({ q: null, items: [], page: 0, done: false })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [opening, setOpening] = useState(null)
  const sentinelRef = useRef(null)
  const requestRef = useRef(0)

  const loadPage = useCallback(
    async (search, page) => {
      const req = ++requestRef.current
      setLoading(true)
      setError('')
      try {
        const items = await api.users(search, page, PAGE_SIZE)
        if (req !== requestRef.current) return
        upsert?.(items)
        setList((prev) => ({
          q: search,
          items: page === 0 ? items : [...prev.items, ...items.filter((u) => !prev.items.some((p) => p.id === u.id))],
          page,
          done: items.length < PAGE_SIZE,
        }))
      } catch (err) {
        if (req === requestRef.current) setError(errorMessage(err))
      } finally {
        if (req === requestRef.current) setLoading(false)
      }
    },
    [upsert],
  )

  useEffect(() => {
    const timer = setTimeout(() => loadPage(q, 0), q ? 300 : 0)
    return () => clearTimeout(timer)
  }, [q, loadPage])

  useEffect(() => {
    const node = sentinelRef.current
    if (!node || list.done || list.q !== q || error) return
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !loading) loadPage(q, list.page + 1)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [list, q, loading, error, loadPage])

  const open = async (user) => {
    if (opening) return
    setOpening(user.id)
    setError('')
    try {
      await onOpenDirect(user.id)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setOpening(null)
    }
  }

  const items = list.q === q ? list.items : []

  return (
    <div className="space-y-0.5">
      {error && (
        <p role="alert" className="mx-1 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {items.map((u) => {
        const me = u.id === meId
        const online = users?.isOnline(u.id)
        return (
          <button
            key={u.id}
            type="button"
            onClick={() => open(u)}
            disabled={me || opening !== null}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              me ? 'cursor-default' : 'hover:bg-muted',
            )}
          >
            <UserAvatar name={u.displayName} userId={u.id} avatarVersion={u.avatarVersion} showPresence />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">
                {u.displayName}
                {me && <span className="font-normal text-muted-foreground"> (bạn)</span>}
              </span>
              <span className="block truncate text-sm text-muted-foreground">@{u.username}</span>
            </span>
            <span className={cn('shrink-0 text-xs', online ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground')}>
              {online ? 'Đang hoạt động' : 'Ngoại tuyến'}
            </span>
          </button>
        )
      })}
      {!loading && items.length === 0 && list.q === q && (
        <p className="px-3 py-2 text-sm text-muted-foreground">
          {q ? `Không có ai khớp với “${q}”.` : 'Chưa có người dùng nào.'}
        </p>
      )}
      {loading && <p className="px-3 py-2 text-sm text-muted-foreground">Đang tải danh sách…</p>}
      <div ref={sentinelRef} className="h-1" aria-hidden="true" />
    </div>
  )
}
