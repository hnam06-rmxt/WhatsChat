import { useState } from 'react'
import { MailCheck, Moon, Sun } from 'lucide-react'
import PasswordChecklist from '@/components/auth/PasswordChecklist'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { isStrongPassword } from '@/lib/password'

const USERNAME_PATTERN = /^[a-zA-Z0-9_.]+$/

const SUBTITLES = {
  login: 'Đăng nhập để tiếp tục trò chuyện.',
  register: 'Tạo tài khoản, mật khẩu tạm sẽ được gửi qua email.',
  registered: 'Kiểm tra email để lấy mật khẩu tạm.',
  change: 'Đây là lần đăng nhập đầu tiên, hãy đặt mật khẩu mới.',
}

function Field({ id, label, hint, ...props }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}

function ErrorText({ children }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  )
}

export default function LoginPage({ theme }) {
  const { signIn } = useAuth()
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [changeToken, setChangeToken] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const go = (next) => {
    setMode(next)
    setError('')
  }

  const run = async (action) => {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const login = (e) => {
    e.preventDefault()
    run(async () => {
      const res = await api.login({ username: username.trim(), password })
      if (res.mustChangePassword) {
        setChangeToken(res.changePasswordToken)
        setNewPassword('')
        setConfirm('')
        go('change')
        return
      }
      signIn(res)
    })
  }

  const register = (e) => {
    e.preventDefault()
    if (!USERNAME_PATTERN.test(username.trim())) {
      setError('Tên đăng nhập chỉ gồm chữ không dấu, số, dấu _ và dấu chấm.')
      return
    }
    run(async () => {
      await api.register({ username: username.trim(), displayName: displayName.trim(), email: email.trim() })
      setPassword('')
      go('registered')
    })
  }

  const changePassword = (e) => {
    e.preventDefault()
    run(async () => {
      const res = await api.changeFirstPassword({
        changePasswordToken: changeToken,
        temporaryPassword: password,
        newPassword,
        confirmPassword: confirm,
      })
      signIn(res)
    })
  }

  const mismatch = confirm.length > 0 && confirm !== newPassword
  const canChange = isStrongPassword(newPassword) && confirm === newPassword && newPassword !== password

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
          <p className="mt-1 text-sm text-muted-foreground">{SUBTITLES[mode]}</p>
        </div>

        {mode === 'login' && (
          <form onSubmit={login} className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
            <Field
              id="username"
              label="Tên đăng nhập"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={50}
              required
              autoFocus
            />
            <Field
              id="password"
              label="Mật khẩu"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={72}
              required
            />
            <ErrorText>{error}</ErrorText>
            <Button type="submit" className="h-10 w-full" disabled={busy}>
              {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </Button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={register} className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
            <Field
              id="username"
              label="Tên đăng nhập"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={3}
              maxLength={50}
              hint="3 đến 50 ký tự: chữ không dấu, số, dấu _ hoặc dấu chấm."
              required
              autoFocus
            />
            <Field
              id="displayName"
              label="Tên hiển thị"
              autoComplete="name"
              placeholder="Ví dụ: Nguyễn Duy Nam"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={100}
              required
            />
            <Field
              id="email"
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={254}
              hint="Mật khẩu tạm sẽ được gửi tới địa chỉ này."
              required
            />
            <ErrorText>{error}</ErrorText>
            <Button type="submit" className="h-10 w-full" disabled={busy}>
              {busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
            </Button>
          </form>
        )}

        {mode === 'registered' && (
          <div className="space-y-4 rounded-2xl border bg-card p-6 text-center shadow-sm" role="status">
            <MailCheck className="mx-auto size-10 text-primary" aria-hidden="true" />
            <p className="text-sm">
              Đã tạo tài khoản <span className="font-semibold">@{username.trim().toLowerCase()}</span>. Mật khẩu tạm đã
              được gửi tới <span className="font-semibold">{email.trim()}</span>.
            </p>
            <p className="text-sm text-muted-foreground">
              Đăng nhập bằng mật khẩu tạm, sau đó bạn sẽ đặt mật khẩu mới.
            </p>
            <Button className="h-10 w-full" onClick={() => go('login')}>
              Đăng nhập
            </Button>
          </div>
        )}

        {mode === 'change' && (
          <form onSubmit={changePassword} className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
            <Field
              id="newPassword"
              label="Mật khẩu mới"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              autoFocus
            />
            <PasswordChecklist password={newPassword} />
            <Field
              id="confirmPassword"
              label="Nhập lại mật khẩu mới"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-invalid={mismatch || undefined}
              required
            />
            {mismatch && <p className="text-xs text-destructive">Mật khẩu nhập lại chưa khớp.</p>}
            {newPassword && newPassword === password && (
              <p className="text-xs text-destructive">Mật khẩu mới phải khác mật khẩu tạm.</p>
            )}
            <ErrorText>{error}</ErrorText>
            <Button type="submit" className="h-10 w-full" disabled={busy || !canChange}>
              {busy ? 'Đang lưu…' : 'Đặt mật khẩu và vào trò chuyện'}
            </Button>
            <button
              type="button"
              onClick={() => go('login')}
              className="w-full text-center text-sm text-muted-foreground hover:text-foreground"
            >
              Quay lại đăng nhập
            </button>
          </form>
        )}

        {(mode === 'login' || mode === 'register') && (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === 'register' ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
            <button
              type="button"
              onClick={() => go(mode === 'register' ? 'login' : 'register')}
              className="font-medium text-primary hover:underline"
            >
              {mode === 'register' ? 'Đăng nhập' : 'Tạo tài khoản'}
            </button>
          </p>
        )}
      </div>
    </main>
  )
}
