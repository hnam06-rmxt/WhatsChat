import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage } from '@/lib/api'

export default function NicknameDialog({ conversation, peer, onChanged, onClose }) {
  const [nickname, setNickname] = useState(conversation.peerNickname ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(value) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api.updateNickname(conversation.id, value)
      onChanged(conversation.id)
      onClose()
    } catch (err) {
      setError(errorMessage(err, 'Không lưu được biệt danh.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Đặt biệt danh</DialogTitle>
          <DialogDescription>
            {peer ? `Chỉ bạn thấy biệt danh của ${peer.displayName}.` : 'Chỉ bạn thấy biệt danh này.'}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault()
          if (nickname.trim()) void save(nickname.trim())
        }}>
          <div className="space-y-2">
            <Label htmlFor="peer-nickname">Biệt danh</Label>
            <Input id="peer-nickname" autoFocus value={nickname} maxLength={100} required disabled={busy}
              onChange={(event) => setNickname(event.target.value)} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            {conversation.peerNickname && (
              <Button type="button" variant="outline" onClick={() => save('')} disabled={busy}>Xóa biệt danh</Button>
            )}
            <Button type="submit" disabled={busy || !nickname.trim()}>Lưu biệt danh</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
