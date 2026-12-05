import { useState } from 'react'
import { Ellipsis, Pin, PinOff, Trash2, Undo2 } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'

const REACTIONS = {
  LIKE: ['👍', 'Thích'], LOVE: ['❤️', 'Yêu thích'], LAUGH: ['😂', 'Haha'],
  WOW: ['😮', 'Ngạc nhiên'], SAD: ['😢', 'Buồn'], ANGRY: ['😡', 'Phẫn nộ'],
}
const optionClass = 'flex items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-accent [&>svg]:size-4'

export default function MessageActions({ message, mine, pinned, canPin, canReact, pinBusy, onPin, onHide, onRecall, onReact }) {
  const [confirm, setConfirm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const reactions = message.reactions ?? []
  const myReaction = reactions.find(({ mine }) => mine)?.emoji
  const recalled = Boolean(message.recalledAt)

  async function run(action) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
      setConfirm(null)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function react(emoji) {
    void run(() => onReact(message.id, emoji === myReaction ? null : emoji))
  }

  function ask(action) {
    setError('')
    setConfirm(action)
  }

  const hiding = confirm === 'hide'
  return (
    <>
      <div className="mt-0.5 flex flex-wrap items-center justify-end gap-1">
        {!recalled && reactions.map(({ emoji, count, mine: selected }) => (
          <button key={emoji} type="button" disabled={busy || !canReact} aria-pressed={selected}
            aria-label={`${REACTIONS[emoji][1]} (${count})`} onClick={() => react(emoji)}
            className={cn('rounded-full border px-1.5 py-0.5 text-xs', selected ? 'bg-background text-foreground' : 'border-current/25')}>
            {REACTIONS[emoji][0]} {count}
          </button>
        ))}
        {pinned && <Pin className="size-3" aria-label="Đã ghim tin nhắn" />}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" disabled={busy} aria-label="Tùy chọn tin nhắn"
              className="rounded p-1 focus-visible:outline md:opacity-60 md:group-hover/message:opacity-100 md:focus-visible:opacity-100">
              <Ellipsis className="size-4" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align={mine ? 'end' : 'start'} sideOffset={5}
              className="z-40 min-w-48 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg">
              {!recalled && canReact && (
                <div className="mb-1 flex items-center gap-0.5 border-b pb-1" aria-label="Biểu cảm">
                  {Object.entries(REACTIONS).map(([emoji, [icon, label]]) => (
                    <DropdownMenu.CheckboxItem key={emoji} checked={emoji === myReaction} aria-label={label}
                      onSelect={() => react(emoji)} title={label}
                      className="rounded px-1.5 py-1 text-base outline-none data-checked:bg-accent data-highlighted:bg-accent">
                      {icon}
                    </DropdownMenu.CheckboxItem>
                  ))}
                </div>
              )}
              {!recalled && canPin && <DropdownMenu.Item className={optionClass} disabled={pinBusy} onSelect={() => onPin(message)}>
                {pinned ? <PinOff /> : <Pin />}{pinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
              </DropdownMenu.Item>}
              {mine && !recalled && <DropdownMenu.Item className={optionClass} onSelect={() => ask('recall')}>
                <Undo2 /> Thu hồi tin nhắn
              </DropdownMenu.Item>}
              <DropdownMenu.Item className={optionClass} onSelect={() => ask('hide')}>
                <Trash2 /> Xóa ở phía tôi
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
      {error && !confirm && <p role="alert" className="max-w-48 text-xs">{error}</p>}
      {confirm && <Dialog open onOpenChange={(open) => { if (!open && !busy) setConfirm(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{hiding ? 'Xóa tin nhắn ở phía tôi' : 'Thu hồi tin nhắn'}</DialogTitle>
            <DialogDescription>{hiding ? 'Tin nhắn sẽ biến mất khỏi lịch sử của bạn.'
              : 'Mọi người trong cuộc trò chuyện sẽ thấy tin nhắn đã được thu hồi.'}</DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Hủy</Button>
            <Button variant="destructive" disabled={busy} onClick={() => run(() => (hiding ? onHide : onRecall)(message.id))}>
              {hiding ? 'Xóa tin nhắn' : 'Thu hồi'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>}
    </>
  )
}
