import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { errorMessage } from '../services/api'
import { useAuth } from '../store/AuthContext'

export default function Login() {
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [form, setForm] = useState({ username: '', displayName: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (user) return <Navigate to="/" replace />

  const isRegister = mode === 'register'
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  function switchMode() {
    setMode(isRegister ? 'login' : 'register')
    setError('')
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (isRegister && form.password !== form.confirm) {
      setError('Mật khẩu nhập lại không khớp')
      return
    }
    setLoading(true)
    try {
      if (isRegister) await register(form.username, form.displayName, form.password)
      else await login(form.username, form.password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <h1>WhatsChat</h1>
        <p className="muted">{isRegister ? 'Tạo tài khoản mới' : 'Đăng nhập để bắt đầu trò chuyện'}</p>

        <label>
          Tên đăng nhập
          <input value={form.username} onChange={set('username')} autoFocus autoComplete="username" required />
        </label>

        {isRegister && (
          <label>
            Tên hiển thị
            <input value={form.displayName} onChange={set('displayName')} required />
          </label>
        )}

        <label>
          Mật khẩu
          <input
            type="password"
            value={form.password}
            onChange={set('password')}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
          />
        </label>

        {isRegister && (
          <label>
            Nhập lại mật khẩu
            <input type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" required />
          </label>
        )}

        {error && <div className="error">{error}</div>}

        <button type="submit" disabled={loading}>
          {loading ? 'Đang xử lý...' : isRegister ? 'Đăng ký' : 'Đăng nhập'}
        </button>

        <p className="muted switch">
          {isRegister ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
          <a href="#" onClick={(e) => { e.preventDefault(); switchMode() }}>
            {isRegister ? 'Đăng nhập' : 'Đăng ký'}
          </a>
        </p>
      </form>
    </div>
  )
}
