import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from './api'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => tokenStore.get())
  const [user, setUser] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const logout = useCallback(() => {
    tokenStore.clear()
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
    tokenStore.set(auth.token)
    setUser(auth.user)
    setToken(auth.token)
    setLoadError(false)
  }, [])

  const value = useMemo(
    () => ({ token, user, loadError, signIn, logout, retry }),
    [token, user, loadError, signIn, logout, retry],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
