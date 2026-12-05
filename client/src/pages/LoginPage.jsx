import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'

const EMPTY = { username: '', familyName: '', givenName: '', email: '', password: '', newPassword: '', confirmPassword: '' }

export default function LoginPage({ theme }) {
  const { signIn } = useAuth()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [changePasswordToken, setChangePasswordToken] = useState('')
  const [busy, setBusy] = useState(false)
  const isRegister = mode === 'register'
  const isChange = mode === 'change'

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const switchMode = () => {
    setMode(mode === 'login' ? 'register' : 'login')
    setForm((current) => ({
      ...EMPTY, username: mode === 'login' && current.username.includes('@') ? '' : current.username,
    }))
    setChangePasswordToken('')
    setNotice('')
    setError('')
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    const familyName = form.familyName.trim()
    const givenName = form.givenName.trim()
    const displayName = familyName + ' ' + givenName
    if (isRegister && (!familyName || !givenName || displayName.length > 100)) {
      setError('Vui lòng nhập cả họ và tên, tối đa 100 ký tự tính cả khoảng cách.')
      return
    }
    if (isChange && form.newPassword !== form.confirmPassword) {
      setError('Mật khẩu nhập lại không khớp.')
      return
    }
    setBusy(true)
    try {
      if (isRegister) {
        await api.register({
          username: form.username.trim(), displayName, email: form.email.trim(),
        })
        setForm({ ...EMPTY, username: form.username.trim() })
        setMode('login')
        setNotice('Tạo tài khoản thành công. Hãy kiểm tra email để lấy mật khẩu tạm.')
      } else if (isChange) {
        signIn(await api.firstPassword({
          changePasswordToken, temporaryPassword: form.password, newPassword: form.newPassword,
          confirmPassword: form.confirmPassword,
        }))
      } else {
        const auth = await api.login({ username: form.username.trim(), password: form.password })
        if (auth.mustChangePassword) {
          setChangePasswordToken(auth.changePasswordToken)
          setForm({ ...EMPTY, username: form.username })
          setMode('change')
        } else signIn(auth)
      }
    } catch (err) {
      if (isChange && err.response?.status === 401) switchMode()
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="relative grid min-h-dvh place-items-center px-4 py-10">
      <Button
        variant="ghost"
        size="icon"
        className="absolute top-4 right-4"
        onClick={theme.toggle}
        aria-label={theme.theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
      >
        {theme.theme === 'dark' ? <Sun /> : <Moon />}
      </Button>

      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <svg viewBox="0 0 24 24" className="size-7" fill="currentColor" aria-hidden="true">
              <path d="M12 3C6.9 3 3 6.6 3 11.1c0 2.4 1.1 4.5 2.9 6l-.6 3.4 3.4-1.7c1 .3 2.1.5 3.3.5 5.1 0 9-3.6 9-8.2S17.1 3 12 3Z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">WhatsChat</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isChange ? 'Bạn cần đổi mật khẩu ở lần đăng nhập đầu tiên.'
              : isRegister ? 'Tạo tài khoản để bắt đầu nhắn tin.' : 'Đăng nhập để tiếp tục trò chuyện.'}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
          {isRegister && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="family-name">Họ</Label>
                <Input id="family-name" autoComplete="family-name" value={form.familyName}
                  onChange={update('familyName')} maxLength={98} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="given-name">Tên</Label>
                <Input id="given-name" autoComplete="given-name" value={form.givenName}
                  onChange={update('givenName')} maxLength={98} required />
              </div>
            </div>
          )}

          {!isChange && <div className="space-y-2">
            <Label htmlFor="username">{isRegister ? 'Username' : 'Username/Gmail'}</Label>
            <Input
              id="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={form.username}
              onChange={update('username')}
              minLength={isRegister ? 3 : undefined}
              maxLength={isRegister ? 50 : 254}
              required
              autoFocus={!isRegister}
            />
          </div>}

          {isRegister && (
            <div className="space-y-2">
              <Label htmlFor="register-email">Gmail</Label>
              <Input id="register-email" type="email" autoComplete="email" value={form.email}
                onChange={update('email')} maxLength={254} required />
            </div>
          )}

          {!isRegister && <div key={isChange ? 'previous-password' : 'login-password'} className="space-y-2">
            <Label htmlFor="password">{isChange ? 'Mật khẩu trước đó' : 'Mật khẩu'}</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={form.password}
              onChange={update('password')}
              autoFocus={isChange}
              required
            />
          </div>}

          {isChange && <>
            <div className="space-y-2">
              <Label htmlFor="new-password">Mật khẩu mới</Label>
              <Input id="new-password" type="password" autoComplete="new-password" minLength={8}
                value={form.newPassword} onChange={update('newPassword')} required />
              <p className="text-xs text-muted-foreground">Ít nhất 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Nhập lại mật khẩu mới</Label>
              <Input id="confirm-password" type="password" autoComplete="new-password"
                value={form.confirmPassword} onChange={update('confirmPassword')} required />
            </div>
          </>}

          {notice && <p role="status" className="rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">{notice}</p>}

          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="h-10 w-full" disabled={busy}>
            {busy ? 'Đang xử lý…' : isChange ? 'Đổi mật khẩu' : isRegister ? 'Tạo tài khoản' : 'Đăng nhập'}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {!isChange && (isRegister ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? ')}
          <button type="button" disabled={busy} onClick={switchMode} className="font-medium text-primary hover:underline">
            {isChange ? 'Quay lại đăng nhập' : isRegister ? 'Đăng nhập' : 'Tạo tài khoản'}
          </button>
        </p>
      </div>
    </main>
  )
}
