import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage } from '@/lib/api'
import UserAvatar from './UserAvatar'

function ContactRow({ contact, busy, onAction }) {
  const { user, status } = contact
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
      <UserAvatar name={user.displayName} userId={user.id} version={user.avatarVersion} size="sm" />
      <div className="min-w-24 flex-1 break-words">
        <p className="font-medium">{user.displayName}</p>
        <p className="text-xs text-muted-foreground">@{user.username}</p>
      </div>
      {status === 'NONE' && <Button size="sm" disabled={busy} onClick={() => onAction(api.requestFriend)}>Gửi lời mời</Button>}
      {status === 'INCOMING' && <>
        <Button size="sm" disabled={busy} onClick={() => onAction(api.acceptFriend)}>Chấp nhận</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction(api.removeFriend)}>Từ chối</Button>
      </>}
      {status === 'OUTGOING' && <Button size="sm" variant="outline" disabled={busy}
        onClick={() => onAction(api.removeFriend)}>Hủy lời mời</Button>}
      {status === 'BLOCKED' && <Button size="sm" variant="outline" disabled={busy}
        onClick={() => onAction(api.unblockContact)}>Bỏ chặn</Button>}
      {status === 'FRIEND' && <span className="text-sm text-muted-foreground">Bạn bè</span>}
      {status === 'UNAVAILABLE' && <span className="text-sm text-muted-foreground">Không thể gửi lời mời</span>}
    </div>
  )
}

export default function ContactsDialog({ contacts, onClose, onChanged }) {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef(null)
  const foundContact = result && (contacts.find(({ user }) => user.id === result.user.id) ?? result)
  const alreadyListed = foundContact && contacts.some(({ user, status }) =>
    user.id === foundContact.user.id && ['INCOMING', 'OUTGOING', 'BLOCKED'].includes(status))
  useEffect(() => () => request.current?.abort(), [])

  async function lookup(event) {
    event.preventDefault()
    const identifier = query.trim()
    if (!identifier || busy) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const contact = await api.findContact(identifier, controller.signal)
      if (!controller.signal.aborted) setResult(contact)
    } catch (err) {
      if (!controller.signal.aborted) setError(errorMessage(err))
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  async function act(contact, action) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action(contact.user.id)
      onChanged()
      if (result?.user.id === contact.user.id) setResult({ ...result,
        status: action === api.requestFriend ? 'OUTGOING' : action === api.acceptFriend ? 'FRIEND' : 'NONE',
      })
    } catch (err) {
      setError(errorMessage(err))
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Kết bạn</DialogTitle>
          <DialogDescription>Tìm chính xác theo username hoặc địa chỉ Gmail.</DialogDescription>
        </DialogHeader>
        <form className="space-y-2" onSubmit={lookup}>
          <Label htmlFor="contact-lookup">Username hoặc Gmail</Label>
          <div className="flex gap-2">
            <Input id="contact-lookup" value={query} maxLength={254} required disabled={busy}
              autoCapitalize="none" onChange={(e) => { setQuery(e.target.value); setResult(null); setError('') }} />
            <Button type="submit" disabled={busy || !query.trim()}>Tìm</Button>
          </div>
        </form>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {foundContact && !alreadyListed && <ContactRow contact={foundContact}
          busy={busy} onAction={(action) => act(foundContact, action)} />}
        {[['INCOMING', 'Lời mời đã nhận'], ['OUTGOING', 'Lời mời đã gửi'], ['BLOCKED', 'Đã chặn']].map(([status, label]) => {
          const rows = contacts.filter((contact) => contact.status === status)
          return rows.length > 0 && (
            <section key={status} className="space-y-2 border-t pt-3">
              <h3 className="font-medium">{label}</h3>
              {rows.map((contact) => <ContactRow key={contact.user.id} contact={contact} busy={busy}
                onAction={(action) => act(contact, action)} />)}
            </section>
          )
        })}
      </DialogContent>
    </Dialog>
  )
}
