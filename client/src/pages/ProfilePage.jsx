import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Camera, KeyRound, LogOut } from 'lucide-react'
import UserAvatar from '@/components/chat/UserAvatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage, tokenStore } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' }

function Feedback({ result }) {
  return result && <p role={result.error ? 'alert' : 'status'} className={
    result.error ? 'text-sm text-destructive' : 'text-sm text-primary'
  }>{result.text}</p>
}

export default function ProfilePage() {
  const { user, updateUser, logout } = useAuth()
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [password, setPassword] = useState(EMPTY)
  const [avatarResult, setAvatarResult] = useState(null)
  const [passwordResult, setPasswordResult] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [changing, setChanging] = useState(false)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  function selectFile(event) {
    const next = event.currentTarget.files[0]
    setAvatarResult(null)
    setFile(null)
    setPreview(null)
    event.currentTarget.value = ''
    if (!next) return
    if (!next.size || next.size > 5 * 1024 * 1024 || (next.type && !['image/jpeg', 'image/png'].includes(next.type))) {
      setAvatarResult({ error: true, text: 'Hãy chọn ảnh PNG hoặc JPEG tối đa 5 MB.' })
      return
    }
    setFile(next)
    setPreview(URL.createObjectURL(next))
  }

  async function saveAvatar(event) {
    event.preventDefault()
    if (!file || uploading) return
    const token = tokenStore.get()
    setUploading(true)
    setAvatarResult(null)
    try {
      const updated = await api.updateAvatar(file)
      if (tokenStore.get() === token) updateUser(updated)
      setFile(null)
      setPreview(null)
      setAvatarResult({ text: 'Đã lưu ảnh đại diện.' })
    } catch (error) {
      setAvatarResult({ error: true, text: errorMessage(error) })
    } finally {
      setUploading(false)
    }
  }

  async function savePassword(event) {
    event.preventDefault()
    if (changing) return
    if (password.newPassword !== password.confirmPassword) {
      setPasswordResult({ error: true, text: 'Mật khẩu nhập lại không khớp.' })
      return
    }
    setChanging(true)
    setPasswordResult(null)
    try {
      await api.updatePassword(password)
      setPassword(EMPTY)
      setPasswordResult({ text: 'Đã đổi mật khẩu.' })
    } catch (error) {
      setPasswordResult({ error: true, text: errorMessage(error) })
    } finally {
      setChanging(false)
    }
  }

  return (
    <main className="min-h-dvh w-full space-y-5 px-4 py-6 md:p-8">
      <Button asChild variant="ghost"><Link to="/"><ArrowLeft /> Về trò chuyện</Link></Button>
      <h1 className="text-2xl font-bold tracking-tight">Hồ sơ của bạn</h1>
      <div className="grid items-start gap-4 md:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
          <UserAvatar name={user.displayName} userId={user.id} version={user.avatarVersion} size="lg" />
          <div className="break-words">
            <h2 className="font-semibold">{user.displayName}</h2>
            <p className="text-sm text-muted-foreground">@{user.username}</p>
          </div>
          <Button variant="outline" onClick={logout} disabled={uploading || changing}><LogOut /> Đăng xuất</Button>
        </aside>
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-semibold"><Camera className="size-4" /> Ảnh đại diện</h2>
            <form className="flex flex-wrap items-start gap-4" onSubmit={saveAvatar}>
              {preview ? <img src={preview} alt="Xem trước ảnh đại diện" className="size-16 rounded-full object-cover" />
                : <UserAvatar name={user.displayName} userId={user.id} version={user.avatarVersion} size="lg" className="size-16" />}
              <div className="min-w-0 flex-1 space-y-3">
                <Label htmlFor="avatar-file">Chọn ảnh PNG hoặc JPEG, tối đa 5 MB</Label>
                <Input id="avatar-file" type="file" accept="image/png,image/jpeg" onChange={selectFile} disabled={uploading} />
                {file && <p className="truncate text-sm text-muted-foreground">{file.name}</p>}
                <Feedback result={avatarResult} />
                <Button disabled={!file || uploading}>{uploading ? 'Đang tải…' : 'Lưu ảnh'}</Button>
              </div>
            </form>
          </section>
          <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-semibold"><KeyRound className="size-4" /> Đổi mật khẩu</h2>
            <form className="max-w-md space-y-4" onSubmit={savePassword}>
              {[
                ['currentPassword', 'Mật khẩu trước đó', 'current-password'],
                ['newPassword', 'Mật khẩu mới', 'new-password'],
                ['confirmPassword', 'Nhập lại mật khẩu mới', 'new-password'],
              ].map(([key, label, autoComplete]) => (
                <div className="space-y-2" key={key}>
                  <Label htmlFor={key}>{label}</Label>
                  <Input id={key} type="password" autoComplete={autoComplete} value={password[key]}
                    minLength={key === 'newPassword' ? 8 : undefined} disabled={changing} required
                    onChange={(event) => setPassword((old) => ({ ...old, [key]: event.target.value }))} />
                </div>
              ))}
              <Feedback result={passwordResult} />
              <Button disabled={changing}>{changing ? 'Đang lưu…' : 'Lưu mật khẩu'}</Button>
            </form>
          </section>
        </div>
      </div>
    </main>
  )
}
