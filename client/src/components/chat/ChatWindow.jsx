import { useMemo, useState } from 'react'
import { ArrowLeft, MessagesSquare, SendHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ChatBubble, ChatBubbleMessage } from '@/components/ui/chat/chat-bubble'
import { ChatInput } from '@/components/ui/chat/chat-input'
import { ChatMessageList } from '@/components/ui/chat/chat-message-list'
import { dayKey, formatDayLabel, formatTime, toDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import UserAvatar from './UserAvatar'

const GROUP_WINDOW_MS = 5 * 60 * 1000

function buildBlocks(messages) {
  const blocks = []
  let lastDay = null
  for (const m of messages) {
    const day = dayKey(m.createdAt)
    if (day && day !== lastDay) {
      blocks.push({ type: 'day', key: `day-${day}`, label: formatDayLabel(m.createdAt) })
      lastDay = day
    }
    const prev = blocks[blocks.length - 1]
    const gap = prev?.type === 'run' ? toDate(m.createdAt) - toDate(prev.items.at(-1).createdAt) : Infinity
    if (prev?.type === 'run' && prev.senderId === m.senderId && gap < GROUP_WINDOW_MS) {
      prev.items.push(m)
    } else {
      blocks.push({ type: 'run', key: `run-${m.id}`, senderId: m.senderId, senderName: m.senderName, items: [m] })
    }
  }
  return blocks
}

function bubbleShape(mine, index, count) {
  if (count === 1) return 'rounded-2xl'
  const first = index === 0
  const last = index === count - 1
  if (mine) return cn('rounded-2xl', !first && 'rounded-tr-md', !last && 'rounded-br-md')
  return cn('rounded-2xl', !first && 'rounded-tl-md', !last && 'rounded-bl-md')
}

function MessageRun({ run, mine, isGroup }) {
  const count = run.items.length
  return (
    <div className={cn('flex flex-col gap-0.5', mine ? 'items-end' : 'items-start')}>
      {!mine && isGroup && <span className="mb-0.5 ml-12 text-xs font-medium text-muted-foreground">{run.senderName}</span>}
      {run.items.map((m, i) => {
        const showAvatar = !mine && i === count - 1
        return (
          <ChatBubble key={m.id} variant={mine ? 'sent' : 'received'} className="max-w-[78%] md:max-w-[65%]">
            {!mine && (
              <span className={cn('w-8 shrink-0', !showAvatar && 'invisible')} aria-hidden={!showAvatar}>
                {showAvatar && <UserAvatar name={run.senderName} size="sm" />}
              </span>
            )}
            <ChatBubbleMessage
              className={cn('px-3.5 py-2 text-[0.9375rem] leading-relaxed', bubbleShape(mine, i, count))}
              title={formatTime(m.createdAt)}
            >
              {m.content}
              {i === count - 1 && (
                <span
                  className={cn(
                    'mt-0.5 block text-right text-[0.6875rem] tabular-nums',
                    mine ? 'text-primary-foreground/75' : 'text-muted-foreground',
                  )}
                >
                  {formatTime(m.createdAt)}
                </span>
              )}
            </ChatBubbleMessage>
          </ChatBubble>
        )
      })}
    </div>
  )
}

export function EmptyChat() {
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div className="max-w-xs">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-accent text-accent-foreground">
          <MessagesSquare className="size-7" />
        </div>
        <h2 className="font-semibold">Chọn một cuộc trò chuyện</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Mở một cuộc trò chuyện ở cột bên trái, hoặc tìm tên một người để bắt đầu nhắn tin.
        </p>
      </div>
    </div>
  )
}

export default function ChatWindow({ conversation, meId, thread, onSend, onLoadOlder, onRetry, onBack }) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const isGroup = conversation.type === 'GROUP'
  const items = thread?.items
  const blocks = useMemo(() => buildBlocks(items ?? []), [items])
  const messageCount = items?.length ?? 0

  const submit = async (e) => {
    e?.preventDefault()
    const content = draft.trim()
    if (!content || sending) return
    setSending(true)
    setSendError('')
    try {
      await onSend(content)
      setDraft('')
    } catch {
      setSendError('Chưa gửi được tin nhắn. Kiểm tra kết nối rồi bấm Gửi lại.')
    } finally {
      setSending(false)
    }
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <section className="flex h-full min-w-0 flex-col bg-background">
      <header className="flex items-center gap-3 border-b bg-card px-3 py-2.5 md:px-5">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label="Quay lại danh sách">
          <ArrowLeft />
        </Button>
        <UserAvatar name={conversation.name} group={isGroup} />
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{conversation.name}</h2>
          <p className="text-xs text-muted-foreground">{isGroup ? 'Nhóm' : 'Trò chuyện riêng'}</p>
        </div>
      </header>

      <div className="min-h-0 flex-1">
        <ChatMessageList className="gap-0 px-3 md:px-6">
          {thread?.hasMore && (
            <div className="flex justify-center">
              <Button variant="outline" size="sm" onClick={onLoadOlder} disabled={thread.loadingOlder}>
                {thread.loadingOlder ? 'Đang tải…' : 'Xem tin nhắn cũ hơn'}
              </Button>
            </div>
          )}
          {thread?.loading && <p className="text-center text-sm text-muted-foreground">Đang tải tin nhắn…</p>}
          {thread?.error && !thread.loading && messageCount === 0 && (
            <div role="alert" className="py-10 text-center text-sm text-muted-foreground">
              <p>Không tải được tin nhắn.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
                Thử lại
              </Button>
            </div>
          )}
          {!thread?.loading && !thread?.error && messageCount === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Chưa có tin nhắn nào. Gửi lời chào đầu tiên nhé.
            </p>
          )}
          {blocks.map((b) =>
            b.type === 'day' ? (
              <div key={b.key} className="flex justify-center">
                <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">{b.label}</span>
              </div>
            ) : (
              <MessageRun key={b.key} run={b} mine={b.senderId === meId} isGroup={isGroup} />
            ),
          )}
        </ChatMessageList>
      </div>

      <form onSubmit={submit} className="border-t bg-card px-3 py-3 md:px-5">
        {sendError && (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {sendError}
          </p>
        )}
        <div className="flex items-end gap-2 rounded-2xl border bg-background p-1.5 focus-within:ring-2 focus-within:ring-ring/50">
          <ChatInput
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={`Nhắn tin tới ${conversation.name}`}
            aria-label="Nội dung tin nhắn"
            maxLength={5000}
            rows={1}
            className="field-sizing-content h-auto max-h-40 min-h-10 border-0 bg-transparent px-3 py-2.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          <Button type="submit" size="icon" className="size-10 shrink-0 rounded-xl" disabled={!draft.trim() || sending} aria-label="Gửi">
            <SendHorizontal />
          </Button>
        </div>
        <p className="mt-1.5 hidden px-1 text-xs text-muted-foreground md:block">Enter để gửi, Shift + Enter để xuống dòng</p>
      </form>
    </section>
  )
}
