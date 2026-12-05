import { useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import PasswordChecklist from '@/components/auth/PasswordChecklist'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { isStrongPassword } from '@/lib/password'
import { useUsers } from '@/lib/users-context'
import UserAvatar from './UserAvatar'

const MAX_AVATAR_BYTES = 5 * 1024 * 1024
const EMPTY = { current: '', next: '', confirm: '' }

function Notice({ kind, children }) {
  if (!children) return null
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={
        kind === 'error'
          ? 'rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive'
          : 'rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground'
      }
    >
      {children}
    </p>
  )
}

export default function ProfileDialog({ open, onOpenChange }) {
  const { user, updateUser } = useAuth()
  const users = useUsers()
  const fileRef = useRef(null)
  const [avatarMsg, setAvatarMsg] = useState({ kind: '', text: '' })
  const [uploading, setUploading] = useState(false)
  const [pw, setPw] = useState(EMPTY)
  const [pwMsg, setPwMsg] = useState({ kind: '', text: '' })
  const [saving, setSaving] = useState(false)

  const reset = () => {
    setPw(EMPTY)
    setPwMsg({ kind: '', text: '' })
    setAvatarMsg({ kind: '', text: '' })
  }

  const handleOpenChange = (value) => {
    if (!value) reset()
    onOpenChange(value)
  }

  const pickAvatar = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!/^image\/(png|jpeg)$/.test(file.type)) {
      setAvatarMsg({ kind: 'error', text: 'Hãy chọn ảnh PNG hoặc JPEG.' })
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarMsg({ kind: 'error', text: 'Ảnh đại diện tối đa 5 MB.' })
      return
    }
    setUploading(true)
    setAvatarMsg({ kind: '', text: '' })
    try {
      const updated = await api.uploadAvatar(file)
      updateUser(updated)
      users?.upsert([updated])
      setAvatarMsg({ kind: 'ok', text: 'Đã cập nhật ảnh đại diện.' })
    } catch (err) {
      setAvatarMsg({ kind: 'error', text: errorMessage(err) })
    } finally {
      setUploading(false)
    }
  }

  const mismatch = pw.confirm.length > 0 && pw.confirm !== pw.next
  const canSave = pw.current && isStrongPassword(pw.next) && pw.confirm === pw.next && pw.next !== pw.current

  const savePassword = async (e) => {
    e.preventDefault()
    setSaving(true)
    setPwMsg({ kind: '', text: '' })
    try {
      await api.changePassword({ currentPassword: pw.current, newPassword: pw.next, confirmPassword: pw.confirm })
      setPw(EMPTY)
      setPwMsg({ kind: 'ok', text: 'Đã đổi mật khẩu.' })
    } catch (err) {
      setPwMsg({ kind: 'error', text: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  const field = (key) => ({
    value: pw[key],
    onChange: (e) => setPw((p) => ({ ...p, [key]: e.target.value })),
  })

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Hồ sơ của bạn</DialogTitle>
          <DialogDescription>Đổi ảnh đại diện hoặc mật khẩu đăng nhập.</DialogDescription>
        </DialogHeader>

        <section className="flex items-center gap-4" aria-label="Ảnh đại diện">
          <UserAvatar name={user.displayName} userId={user.id} avatarVersion={user.avatarVersion ?? null} size="xl" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate font-semibold">{user.displayName}</p>
            <p className="truncate text-sm text-muted-foreground">@{user.username}</p>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={pickAvatar} />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
              <Camera />
              {uploading ? 'Đang tải ảnh…' : 'Đổi ảnh đại diện'}
            </Button>
          </div>
        </section>
        <p className="-mt-2 text-xs text-muted-foreground">Ảnh PNG hoặc JPEG, tối đa 5 MB.</p>
        <Notice kind={avatarMsg.kind}>{avatarMsg.text}</Notice>

        <Separator />

        <form onSubmit={savePassword} className="space-y-3" aria-label="Đổi mật khẩu">
          <h3 className="font-semibold">Đổi mật khẩu</h3>
          <div className="space-y-2">
            <Label htmlFor="current-password">Mật khẩu hiện tại</Label>
            <Input id="current-password" type="password" autoComplete="current-password" required {...field('current')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-new-password">Mật khẩu mới</Label>
            <Input id="profile-new-password" type="password" autoComplete="new-password" required {...field('next')} />
          </div>
          <PasswordChecklist password={pw.next} />
          <div className="space-y-2">
            <Label htmlFor="profile-confirm-password">Nhập lại mật khẩu mới</Label>
            <Input
              id="profile-confirm-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={mismatch || undefined}
              required
              {...field('confirm')}
            />
          </div>
          {mismatch && <p className="text-xs text-destructive">Mật khẩu nhập lại chưa khớp.</p>}
          <Notice kind={pwMsg.kind}>{pwMsg.text}</Notice>
          <div className="flex justify-end">
            <Button type="submit" disabled={saving || !canSave}>
              {saving ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
