import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'

const EMPTY = { username: '', displayName: '', password: '' }

export default function LoginPage({ theme }) {
  const { signIn } = useAuth()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const isRegister = mode === 'register'

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const switchMode = () => {
    setMode(isRegister ? 'login' : 'register')
    setError('')
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const auth = isRegister
        ? await api.register({
            username: form.username.trim(),
            displayName: form.displayName.trim(),
            password: form.password,
          })
        : await api.login({ username: form.username.trim(), password: form.password })
      signIn(auth)
    } catch (err) {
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
            {isRegister ? 'Tạo tài khoản để bắt đầu nhắn tin.' : 'Đăng nhập để tiếp tục trò chuyện.'}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
          <div className="space-y-2">
            <Label htmlFor="username">Tên đăng nhập</Label>
            <Input
              id="username"
              autoComplete="username"
              value={form.username}
              onChange={update('username')}
              minLength={3}
              maxLength={50}
              required
              autoFocus
            />
          </div>

          {isRegister && (
            <div className="space-y-2">
              <Label htmlFor="displayName">Tên hiển thị</Label>
              <Input
                id="displayName"
                autoComplete="name"
                placeholder="Ví dụ: Nguyễn Duy Nam"
                value={form.displayName}
                onChange={update('displayName')}
                maxLength={100}
                required
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="password">Mật khẩu</Label>
            <Input
              id="password"
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              value={form.password}
              onChange={update('password')}
              minLength={isRegister ? 6 : undefined}
              maxLength={72}
              required
            />
            {isRegister && <p className="text-xs text-muted-foreground">Ít nhất 6 ký tự.</p>}
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="h-10 w-full" disabled={busy}>
            {busy ? 'Đang xử lý…' : isRegister ? 'Tạo tài khoản' : 'Đăng nhập'}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {isRegister ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
          <button type="button" onClick={switchMode} className="font-medium text-primary hover:underline">
            {isRegister ? 'Đăng nhập' : 'Tạo tài khoản'}
          </button>
        </p>
      </div>
    </main>
  )
}
