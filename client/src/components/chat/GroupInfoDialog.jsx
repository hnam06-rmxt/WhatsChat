import { useState } from 'react'
import { UserMinus, UserPlus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { api, errorMessage } from '@/lib/api'
import { useUserSearch } from '@/lib/useUserSearch'
import { useUsers } from '@/lib/users-context'
import UserAvatar from './UserAvatar'

const ROLE_LABEL = { OWNER: 'Chủ nhóm', ADMIN: 'Quản trị viên', MEMBER: 'Thành viên' }

function canRemove(actorRole, target, meId) {
  if (target.user.id === meId || target.role === 'OWNER') return false
  if (actorRole === 'OWNER') return true
  return actorRole === 'ADMIN' && target.role === 'MEMBER'
}

export default function GroupInfoDialog({ open, onOpenChange, conversation, state, meId, onChanged, onDissolved }) {
  const users = useUsers()
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirming, setConfirming] = useState(false)

  const members = state?.members ?? []
  const requests = state?.requests ?? []
  const myRole = members.find((m) => m.user.id === meId)?.role
  const canManage = myRole === 'OWNER' || myRole === 'ADMIN'
  const exclude = [...members.map((m) => m.user.id), ...requests.map((r) => r.user.id)]
  const search = useUserSearch(query, exclude)

  const handleOpenChange = (value) => {
    if (!value) {
      setQuery('')
      setError('')
      setNotice('')
      setConfirming(false)
    }
    onOpenChange(value)
  }

  const act = async (key, action, done) => {
    setBusy(key)
    setError('')
    setNotice('')
    try {
      await action()
      if (done) setNotice(done)
      onChanged()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const add = (u) =>
    canManage
      ? act(`add-${u.id}`, () => api.addMember(conversation.id, u.id), `Đã thêm ${u.displayName} vào nhóm.`)
      : act(`add-${u.id}`, () => api.requestMember(conversation.id, u.id), `Đã gửi đề xuất thêm ${u.displayName}, chờ chủ nhóm duyệt.`)

  const dissolve = async () => {
    setBusy('dissolve')
    setError('')
    try {
      await api.deleteGroup(conversation.id)
      handleOpenChange(false)
      onDissolved()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{conversation.name}</DialogTitle>
          <DialogDescription>
            {members.length} thành viên{myRole ? `, bạn là ${ROLE_LABEL[myRole].toLowerCase()}` : ''}.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">
            {notice}
          </p>
        )}

        <section aria-labelledby="members-heading" className="space-y-1">
          <h3 id="members-heading" className="text-sm font-semibold">
            Thành viên
          </h3>
          <ul className="space-y-0.5">
            {members.map((m) => (
              <li key={m.user.id} className="flex items-center gap-3 rounded-lg px-1 py-1.5">
                <UserAvatar
                  name={m.user.displayName}
                  userId={m.user.id}
                  avatarVersion={m.user.avatarVersion}
                  size="sm"
                  showPresence
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {m.user.displayName}
                    {m.user.id === meId && <span className="font-normal text-muted-foreground"> (bạn)</span>}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    @{m.user.username}
                    {users?.isOnline(m.user.id) ? ', đang hoạt động' : ''}
                  </span>
                </span>
                {m.role !== 'MEMBER' && <Badge variant={m.role === 'OWNER' ? 'default' : 'secondary'}>{ROLE_LABEL[m.role]}</Badge>}
                {canRemove(myRole, m, meId) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    aria-label={`Xoá ${m.user.displayName} khỏi nhóm`}
                    disabled={busy !== null}
                    onClick={() =>
                      act(`rm-${m.user.id}`, () => api.removeMember(conversation.id, m.user.id), `Đã xoá ${m.user.displayName} khỏi nhóm.`)
                    }
                  >
                    <UserMinus />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>

        {requests.length > 0 && (
          <section aria-labelledby="requests-heading" className="space-y-1">
            <h3 id="requests-heading" className="text-sm font-semibold">
              {canManage ? 'Đề xuất chờ duyệt' : 'Đề xuất của bạn đang chờ duyệt'}
            </h3>
            <ul className="space-y-0.5">
              {requests.map((r) => (
                <li key={r.user.id} className="flex items-center gap-3 rounded-lg px-1 py-1.5">
                  <UserAvatar name={r.user.displayName} userId={r.user.id} avatarVersion={r.user.avatarVersion} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.user.displayName}</span>
                  {canManage ? (
                    <span className="flex gap-1">
                      <Button
                        size="sm"
                        disabled={busy !== null}
                        onClick={() =>
                          act(`ok-${r.user.id}`, () => api.reviewMember(conversation.id, r.user.id, true), `Đã thêm ${r.user.displayName} vào nhóm.`)
                        }
                      >
                        Duyệt
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy !== null}
                        onClick={() => act(`no-${r.user.id}`, () => api.reviewMember(conversation.id, r.user.id, false), 'Đã từ chối đề xuất.')}
                      >
                        Từ chối
                      </Button>
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Chờ duyệt</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <Separator />

        <section className="space-y-2">
          <Label htmlFor="add-member-search">{canManage ? 'Thêm thành viên' : 'Đề xuất thêm người'}</Label>
          {!canManage && (
            <p className="text-xs text-muted-foreground">Chỉ chủ nhóm mới thêm trực tiếp được. Đề xuất của bạn sẽ chờ chủ nhóm duyệt.</p>
          )}
          <Input
            id="add-member-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên hoặc tên đăng nhập"
          />
          {search.active && (
            <div className="max-h-52 space-y-0.5 overflow-y-auto rounded-lg border p-1">
              {search.loading && <p className="px-2 py-2 text-sm text-muted-foreground">Đang tìm…</p>}
              {!search.loading && search.results.length === 0 && (
                <p className="px-2 py-2 text-sm text-muted-foreground">Không có ai để thêm.</p>
              )}
              {search.results.map((u) => (
                <div key={u.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
                  <UserAvatar name={u.displayName} userId={u.id} avatarVersion={u.avatarVersion} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{u.displayName}</span>
                    <span className="block truncate text-xs text-muted-foreground">@{u.username}</span>
                  </span>
                  <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => add(u)}>
                    <UserPlus />
                    {canManage ? 'Thêm' : 'Đề xuất'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>

        {myRole === 'OWNER' && (
          <>
            <Separator />
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-destructive">Giải tán nhóm</h3>
              {confirming ? (
                <div className="space-y-2 rounded-lg border border-destructive/40 p-3" role="alert">
                  <p className="text-sm">
                    Xoá nhóm “{conversation.name}” cùng toàn bộ tin nhắn cho mọi thành viên? Không thể hoàn tác.
                  </p>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setConfirming(false)} disabled={busy !== null}>
                      Giữ nhóm
                    </Button>
                    <Button variant="destructive" size="sm" onClick={dissolve} disabled={busy !== null}>
                      {busy === 'dissolve' ? 'Đang giải tán…' : 'Giải tán nhóm'}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="outline" className="text-destructive" onClick={() => setConfirming(true)}>
                  Giải tán nhóm
                </Button>
              )}
            </section>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
