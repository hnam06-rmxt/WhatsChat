import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage } from '@/lib/api'
import { useUserSearch } from '@/lib/useUserSearch'
import UserAvatar from './UserAvatar'

const ROLES = { OWNER: 'Chủ nhóm', ADMIN: 'Quản trị viên', MEMBER: 'Thành viên' }

export default function GroupDetails({ conversation, detail, meId, onClose, onChanged, onDeleted }) {
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [newName, setNewName] = useState(null)
  const { id } = conversation
  const members = detail.members
  const requests = detail.requests
  const owner = members.some((member) => member.user.id === meId && member.role === 'OWNER')
  const manager = owner || members.some((member) => member.user.id === meId && member.role === 'ADMIN')
  const search = useUserSearch(query, meId, { browse: true })
  const excluded = new Set([...members.map(({ user }) => user.id), ...requests.map(({ user }) => user.id)])
  const people = search.results.filter((person) => !excluded.has(person.id))

  async function execute(action, success) {
    if (busy) return
    setBusy(true)
    setFeedback(null)
    try {
      await action()
      setConfirmation(null)
      setFeedback({ text: success })
      onChanged(id)
    } catch (error) {
      setFeedback({ error: true, text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{conversation.name}</DialogTitle>
          <DialogDescription>{members.length} thành viên</DialogDescription>
        </DialogHeader>
        {feedback && <p role={feedback.error ? 'alert' : 'status'}
          className={feedback.error ? 'text-sm text-destructive' : 'text-sm text-primary'}>{feedback.text}</p>}
        {manager && (newName === null ? (
          <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={busy}
            onClick={() => setNewName(conversation.name)}>Đổi tên nhóm</Button>
        ) : (
          <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault()
            if (!newName.trim()) return
            void execute(async () => {
              await api.renameGroup(id, newName.trim())
              setNewName(null)
            }, 'Đã đổi tên nhóm.')
          }}>
            <Label htmlFor="new-group-name">Tên nhóm mới</Label>
            <Input id="new-group-name" autoFocus value={newName} maxLength={100} required disabled={busy}
              onChange={(event) => setNewName(event.target.value)} />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={busy || !newName.trim()}>Lưu tên nhóm</Button>
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setNewName(null)}>Hủy</Button>
            </div>
          </form>
        ))}
        <ul className="space-y-2">
          {members.map(({ user, role }) => (
            <li key={user.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-2 py-2">
              <UserAvatar name={user.displayName} userId={user.id} version={user.avatarVersion} size="sm" />
              <span className="min-w-24 grow">
                <span className="block break-words text-sm font-medium">{user.displayName}</span>
                <span className="text-xs text-muted-foreground">{ROLES[role]}</span>
              </span>
              {owner && role !== 'OWNER' && <Button size="sm" variant="ghost" disabled={busy}
                onClick={() => execute(() => api.memberRole(id, user.id, role === 'ADMIN' ? 'MEMBER' : 'ADMIN'), 'Đã cập nhật quyền.')}>
                {role === 'ADMIN' ? 'Bỏ quyền quản trị' : 'Đặt làm quản trị'}
              </Button>}
              {((role === 'MEMBER' && manager) || (role === 'ADMIN' && owner)) && (
                <Button size="sm" variant="ghost" className="text-destructive" disabled={busy}
                  onClick={() => setConfirmation({ user })}>Xóa thành viên</Button>
              )}
            </li>
          ))}
        </ul>
        {requests.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Yêu cầu đang chờ</h3>
            {requests.map(({ user }) => (
              <div key={user.id} className="flex flex-wrap items-center gap-2">
                <span className="grow text-sm">{user.displayName}</span>
                {manager && <>
                  <Button size="sm" disabled={busy}
                    onClick={() => execute(() => api.reviewMember(id, user.id, true), 'Đã duyệt yêu cầu.')}>Duyệt</Button>
                  <Button size="sm" variant="outline" disabled={busy}
                    onClick={() => execute(() => api.reviewMember(id, user.id, false), 'Đã từ chối yêu cầu.')}>Từ chối</Button>
                </>}
              </div>
            ))}
          </section>
        )}
        <div className="space-y-2 border-t pt-3">
          <Label htmlFor="invite-query">{manager ? 'Thêm thành viên' : 'Đề xuất thành viên'}</Label>
          <Input id="invite-query" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên hoặc tên đăng nhập" />
          <div className="max-h-44 space-y-1 overflow-y-auto">
            {people.map((person) => (
              <div key={person.id} className="flex items-center justify-between gap-2 p-1 text-sm">
                {person.displayName}
                <Button size="sm" variant="outline" disabled={busy} onClick={() => execute(
                  () => manager ? api.addMember(id, person.id) : api.requestMember(id, person.id),
                  manager ? 'Đã thêm thành viên.' : 'Đã gửi yêu cầu chờ duyệt.',
                )}>{manager ? 'Thêm' : 'Đề xuất'}</Button>
              </div>
            ))}
            {search.loading && <p className="text-xs text-muted-foreground">Đang tìm…</p>}
            {search.error && <p role="alert" className="text-sm text-destructive">
              {search.error} <Button variant="ghost" size="sm" onClick={search.retry}>Thử lại</Button>
            </p>}
            {!people.length && !search.loading && !search.error && <p className="text-xs text-muted-foreground">Không có người phù hợp.</p>}
            {search.more && <Button size="sm" variant="ghost" onClick={search.loadMore}>Xem thêm</Button>}
          </div>
        </div>
        {owner && <Button variant="outline" className="justify-self-start text-destructive" disabled={busy}
          onClick={() => setConfirmation({ group: true })}>Xóa nhóm</Button>}
        {confirmation && <div className="space-y-2 rounded-lg border border-destructive/40 p-3">
          <p className="text-sm">{confirmation.group ? 'Xóa nhóm và toàn bộ tin nhắn trong nhóm?'
            : 'Xóa ' + confirmation.user.displayName + ' khỏi nhóm?'}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirmation(null)}>Hủy</Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => execute(
              confirmation.group ? async () => { await api.deleteGroup(id); onDeleted(id) }
                : () => api.removeMember(id, confirmation.user.id),
              confirmation.group ? 'Đã xóa nhóm.' : 'Đã xóa thành viên.',
            )}>Xác nhận xóa</Button>
          </div>
        </div>}
      </DialogContent>
    </Dialog>
  )
}
