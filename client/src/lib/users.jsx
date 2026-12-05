import { useCallback, useMemo, useState } from 'react'
import { api } from './api'
import { UsersContext } from './users-context'

const PAGE = 100

export function UsersProvider({ children }) {
  const [byId, setById] = useState(() => new Map())
  const [presence, setPresence] = useState({ revision: -1, online: new Set() })

  const upsert = useCallback((users) => {
    setById((prev) => {
      let next = prev
      for (const u of users) {
        if (!u?.id) continue
        const old = prev.get(u.id)
        if (old && old.avatarVersion === u.avatarVersion && old.displayName === u.displayName) continue
        if (next === prev) next = new Map(prev)
        next.set(u.id, { ...old, ...u })
      }
      return next
    })
  }, [])

  const applyPresence = useCallback((dto, force = false) => {
    setPresence((p) =>
      !force && dto.revision <= p.revision ? p : { revision: dto.revision, online: new Set(dto.onlineUserIds) },
    )
  }, [])

  const refreshUsers = useCallback(async () => {
    for (let page = 0; page < 50; page++) {
      const list = await api.users('', page, PAGE)
      upsert(list)
      if (list.length < PAGE) break
    }
  }, [upsert])

  const refreshPresence = useCallback(
    () => api.presence().then((dto) => applyPresence(dto, true)).catch(() => {}),
    [applyPresence],
  )

  const value = useMemo(
    () => ({
      byId,
      online: presence.online,
      isOnline: (id) => presence.online.has(id),
      upsert,
      applyPresence,
      refreshUsers,
      refreshPresence,
    }),
    [byId, presence.online, upsert, applyPresence, refreshUsers, refreshPresence],
  )
  return <UsersContext.Provider value={value}>{children}</UsersContext.Provider>
}
