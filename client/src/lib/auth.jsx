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
    const controller = new AbortController()
    api
      .me(controller.signal)
      .then((me) => { if (!controller.signal.aborted) setUser(me) })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err.response?.status === 401) logout()
        else setLoadError(true)
      })
    return () => controller.abort()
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

  const updateUser = useCallback((profile) => {
    setUser((current) => current?.id === profile.id ? profile : current)
  }, [])

  const value = useMemo(
    () => ({ token, user, loadError, signIn, logout, retry, updateUser }),
    [token, user, loadError, signIn, logout, retry, updateUser],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
