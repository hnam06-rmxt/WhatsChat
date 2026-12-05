import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/api'
import { useUserSearch } from '@/lib/useUserSearch'
import { cn } from '@/lib/utils'
import UserAvatar from './UserAvatar'

export default function NewGroupDialog({ open, onOpenChange, meId, onCreate }) {
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  const [members, setMembers] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const search = useUserSearch(query, meId, { browse: true, enabled: open })

  const reset = () => {
    setName('')
    setQuery('')
    setMembers([])
    setError('')
  }

  const toggle = (user) =>
    setMembers((list) => (list.some((m) => m.id === user.id) ? list.filter((m) => m.id !== user.id) : [...list, user]))

  const handleOpenChange = (value) => {
    if (!value) reset()
    onOpenChange(value)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busy || !name.trim() || members.length < 2) return
    setBusy(true)
    setError('')
    try {
      await onCreate(name.trim(), members.map((m) => m.id))
      handleOpenChange(false)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Tạo nhóm</DialogTitle>
            <DialogDescription>Chọn ít nhất hai người khác. Nhóm cần tối thiểu ba người tính cả bạn.</DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="group-name">Tên nhóm</Label>
            <Input
              id="group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Nhóm đồ án Lập trình mạng"
              maxLength={100}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="group-search">Thành viên</Label>
            {members.length > 0 && (
              <ul className="flex flex-wrap gap-1.5" aria-label="Thành viên đã chọn">
                {members.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => toggle(m)}
                      className="inline-flex items-center gap-1 rounded-full bg-accent py-1 pr-2 pl-3 text-sm text-accent-foreground hover:bg-accent/80"
                      aria-label={`Bỏ ${m.displayName} khỏi nhóm`}
                    >
                      {m.displayName}
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Input
              id="group-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo tên hoặc tên đăng nhập"
            />
            {search.active && (
              <div className="max-h-52 space-y-0.5 overflow-y-auto rounded-lg border p-1">
                {search.loading && <p className="px-2 py-2 text-sm text-muted-foreground">Đang tìm…</p>}
                {search.error && <p role="alert" className="px-2 text-sm text-destructive">
                  {search.error} <Button type="button" variant="ghost" size="sm" onClick={search.retry}>Thử lại</Button>
                </p>}
                {!search.loading && !search.error && search.results.length === 0 && (
                  <p className="px-2 py-2 text-sm text-muted-foreground">Không có ai khớp.</p>
                )}
                {search.results.map((u) => {
                  const picked = members.some((m) => m.id === u.id)
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggle(u)}
                      aria-pressed={picked}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted',
                        picked && 'bg-accent text-accent-foreground hover:bg-accent',
                      )}
                    >
                      <UserAvatar name={u.displayName} userId={u.id} version={u.avatarVersion} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{u.displayName}</span>
                        <span className="block truncate text-xs text-muted-foreground">@{u.username}</span>
                      </span>
                      {picked && <Check className="size-4 text-primary" />}
                    </button>
                  )
                })}
                {search.more && <Button type="button" variant="ghost" size="sm" onClick={search.loadMore}>Xem thêm</Button>}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Huỷ
            </Button>
            <Button type="submit" disabled={busy || !name.trim() || members.length < 2}>
              {busy ? 'Đang tạo…' : `Tạo nhóm${members.length ? ` (${members.length + 1} người)` : ''}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
