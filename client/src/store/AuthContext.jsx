import { createContext, useContext, useState } from 'react'
import api from '../services/api'

const AuthContext = createContext(null)

function loadUser() {
  try {
    return JSON.parse(localStorage.getItem('user'))
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadUser)

  function save({ token, user }) {
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(user))
    setUser(user)
  }

  async function login(username, password) {
    const { data } = await api.post('/auth/login', { username, password })
    save(data)
  }

  async function register(username, displayName, password) {
    const { data } = await api.post('/auth/register', { username, displayName, password })
    save(data) // đăng ký xong vào luôn, không cần đăng nhập lại
  }

  function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext)
}
