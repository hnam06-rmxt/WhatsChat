import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from './api'
import { AuthContext } from './auth-context'
import { clearAvatarCache } from './avatars'
import { clearAttachmentCache } from './files'

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => tokenStore.get())
  const [user, setUser] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const logout = useCallback(() => {
    tokenStore.clear()
    clearAvatarCache()
    clearAttachmentCache()
    setToken(null)
    setUser(null)
    setLoadError(false)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
  }, [logout])

  useEffect(() => {
    if (!token || user) return
    let alive = true
    api
      .me()
      .then((me) => alive && setUser(me))
      .catch((err) => {
        if (!alive) return
        if (err.response?.status === 401) logout()
        else setLoadError(true)
      })
    return () => {
      alive = false
    }
  }, [token, user, logout, attempt])

  const retry = useCallback(() => {
    setLoadError(false)
    setAttempt((n) => n + 1)
  }, [])

  const signIn = useCallback((auth) => {
    if (!auth?.token || !auth.user) throw new Error('Phản hồi đăng nhập thiếu token')
    tokenStore.set(auth.token)
    setUser(auth.user)
    setToken(auth.token)
    setLoadError(false)
  }, [])

  const updateUser = useCallback((next) => setUser((u) => (u ? { ...u, ...next } : u)), [])

  const value = useMemo(
    () => ({ token, user, loadError, signIn, logout, retry, updateUser }),
    [token, user, loadError, signIn, logout, retry, updateUser],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
