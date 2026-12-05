import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Download, FileText, Info, MessagesSquare, Paperclip, Pin, PinOff, SendHorizontal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ChatBubble, ChatBubbleMessage } from '@/components/ui/chat/chat-bubble'
import { ChatInput } from '@/components/ui/chat/chat-input'
import { ChatMessageList } from '@/components/ui/chat/chat-message-list'
import { blobErrorMessage, errorMessage } from '@/lib/api'
import { downloadAttachment, formatSize, isImageName, MAX_FILE_BYTES, useAttachmentUrl } from '@/lib/files'
import { dayKey, formatDayLabel, formatTime, messageSummary, toDate } from '@/lib/format'
import { useUsers } from '@/lib/users-context'
import { cn } from '@/lib/utils'
import UserAvatar from './UserAvatar'

const GROUP_WINDOW_MS = 5 * 60 * 1000
const LOAD_MORE_PX = 120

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

function seenLabel(conversation, state, meId, message) {
  const others = (state?.members ?? []).filter((m) => m.user.id !== meId)
  if (others.length === 0) return null
  const seen = others.filter((m) => (m.lastReadMessageId ?? 0) >= message.id)
  if (conversation.type === 'DIRECT') return seen.length ? 'Đã xem' : 'Đã gửi'
  if (seen.length === 0) return 'Đã gửi, chưa ai xem'
  if (seen.length === others.length) return 'Mọi người đã xem'
  const names = seen.map((m) => m.user.displayName)
  return names.length <= 3 ? `Đã xem: ${names.join(', ')}` : `Đã xem: ${names.slice(0, 3).join(', ')} và ${names.length - 3} người khác`
}

function Attachment({ conversationId, message, mine }) {
  const image = isImageName(message.fileName)
  const preview = useAttachmentUrl(conversationId, message.id, image)
  const [error, setError] = useState('')

  const download = async () => {
    setError('')
    try {
      await downloadAttachment(conversationId, message.id, message.fileName)
    } catch (err) {
      setError(await blobErrorMessage(err))
    }
  }

  return (
    <span className="block">
      {image && preview.url && (
        <button type="button" onClick={download} className="mb-1.5 block overflow-hidden rounded-xl" aria-label={`Tải ảnh ${message.fileName}`}>
          <img src={preview.url} alt={message.fileName} className="max-h-64 w-auto max-w-full object-contain" />
        </button>
      )}
      <button
        type="button"
        onClick={download}
        className={cn(
          'flex w-full min-w-48 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left',
          mine ? 'bg-primary-foreground/15 hover:bg-primary-foreground/25' : 'bg-background/70 hover:bg-background',
        )}
      >
        <FileText className="size-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{message.fileName}</span>
          <span className={cn('block text-xs', mine ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
            {formatSize(message.fileSize)}
          </span>
        </span>
        <Download className="size-4 shrink-0" aria-hidden="true" />
        <span className="sr-only">Tải xuống</span>
      </button>
      {error && (
        <span role="alert" className="mt-1 block text-xs">
          {error}
        </span>
      )}
    </span>
  )
}

function MessageRun({ run, mine, isGroup, conversationId, pinnedId, highlightId, status, onTogglePin }) {
  const count = run.items.length
  return (
    <div className={cn('flex flex-col gap-0.5', mine ? 'items-end' : 'items-start')}>
      {!mine && isGroup && <span className="mb-0.5 ml-12 text-xs font-medium text-muted-foreground">{run.senderName}</span>}
      {run.items.map((m, i) => {
        const showAvatar = !mine && i === count - 1
        const pinned = m.id === pinnedId
        return (
          <ChatBubble
            key={m.id}
            id={`msg-${m.id}`}
            variant={mine ? 'sent' : 'received'}
            className="max-w-[85%] scroll-mt-24 md:max-w-[65%]"
          >
            {!mine && (
              <span className={cn('w-8 shrink-0', !showAvatar && 'invisible')} aria-hidden={!showAvatar}>
                {showAvatar && <UserAvatar name={run.senderName} userId={run.senderId} size="sm" />}
              </span>
            )}
            <ChatBubbleMessage
              className={cn(
                'px-3.5 py-2 text-[0.9375rem] leading-relaxed break-words transition-shadow',
                bubbleShape(mine, i, count),
                highlightId === m.id && 'ring-2 ring-amber-400 ring-offset-2 ring-offset-background',
              )}
              title={formatTime(m.createdAt)}
            >
              {m.fileName && <Attachment conversationId={conversationId} message={m} mine={mine} />}
              {m.content && <span className={cn('block whitespace-pre-wrap', m.fileName && 'mt-1.5')}>{m.content}</span>}
              {i === count - 1 && (
                <span
                  className={cn(
                    'mt-0.5 block text-right text-[0.6875rem] tabular-nums',
                    mine ? 'text-primary-foreground/75' : 'text-muted-foreground',
                  )}
                >
                  {pinned && <Pin className="mr-1 inline size-3 align-[-2px]" aria-label="Đã ghim" />}
                  {formatTime(m.createdAt)}
                </span>
              )}
            </ChatBubbleMessage>
            <span className="self-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                onClick={() => onTogglePin(m, pinned)}
                className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label={pinned ? 'Bỏ ghim tin nhắn này' : 'Ghim tin nhắn này'}
                title={pinned ? 'Bỏ ghim' : 'Ghim tin nhắn'}
              >
                {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
              </button>
            </span>
          </ChatBubble>
        )
      })}
      {status && <span className="mt-0.5 pr-1 text-xs text-muted-foreground">{status}</span>}
    </div>
  )
}

export function EmptyChat({ notice, onDismissNotice }) {
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div className="max-w-xs">
        {notice && (
          <div role="status" className="mb-6 flex items-start gap-2 rounded-xl bg-accent p-3 text-left text-sm text-accent-foreground">
            <span className="flex-1">{notice}</span>
            <button type="button" onClick={onDismissNotice} aria-label="Đóng thông báo" className="opacity-70 hover:opacity-100">
              <X className="size-4" />
            </button>
          </div>
        )}
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-accent text-accent-foreground">
          <MessagesSquare className="size-7" />
        </div>
        <h2 className="font-semibold">Chọn một cuộc trò chuyện</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Mở một cuộc trò chuyện ở cột bên trái, hoặc vào tab Mọi người để bắt đầu nhắn tin.
        </p>
      </div>
    </div>
  )
}

export default function ChatWindow({
  conversation,
  meId,
  thread,
  state,
  onSend,
  onSendFile,
  onLoadOlder,
  onRetry,
  onBack,
  onOpenInfo,
  onPin,
  onUnpin,
}) {
  const users = useUsers()
  const [draft, setDraft] = useState('')
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [actionError, setActionError] = useState('')
  const [highlightId, setHighlightId] = useState(null)
  const listRef = useRef(null)
  const fileRef = useRef(null)
  const inputRef = useRef(null)
  const anchorRef = useRef(null)
  const isGroup = conversation.type === 'GROUP'
  const items = thread?.items
  const blocks = useMemo(() => buildBlocks(items ?? []), [items])
  const messageCount = items?.length ?? 0
  const firstId = items?.[0]?.id
  const pinned = state?.pinnedMessage ?? null
  const myLast = useMemo(() => (items ? [...items].reverse().find((m) => m.senderId === meId) : null), [items, meId])
  const myLastStatus = myLast ? seenLabel(conversation, state, meId, myLast) : null
  const peerOnline = conversation.peerId && users?.isOnline(conversation.peerId)
  const canLoadMore = Boolean(thread?.hasMore) && !thread?.loadingOlder && !thread?.loading && !thread?.olderError

  const loadOlder = (retry = false) => {
    const el = listRef.current
    if (!el || !(canLoadMore || (retry && thread?.olderError))) return
    anchorRef.current = { height: el.scrollHeight, top: el.scrollTop }
    onLoadOlder()
  }

  useLayoutEffect(() => {
    const el = listRef.current
    const anchor = anchorRef.current
    if (!el || !anchor) return
    anchorRef.current = null
    el.scrollTop = el.scrollHeight - anchor.height + anchor.top
  }, [firstId])

  useEffect(() => {
    const el = listRef.current
    if (el && canLoadMore && el.scrollHeight <= el.clientHeight + LOAD_MORE_PX) loadOlder()
  })

  const onScroll = (e) => {
    if (e.currentTarget.scrollTop < LOAD_MORE_PX) loadOlder()
  }

  const pickFile = (e) => {
    const chosen = e.target.files?.[0]
    e.target.value = ''
    if (!chosen) return
    if (chosen.size > MAX_FILE_BYTES) {
      setSendError('Tệp đính kèm tối đa 10 MB.')
      return
    }
    setSendError('')
    setFile(chosen)
    inputRef.current?.focus()
  }

  const submit = async (e) => {
    e?.preventDefault()
    const content = draft.trim()
    if ((!content && !file) || sending) return
    setSending(true)
    setSendError('')
    try {
      if (file) await onSendFile(file, content)
      else await onSend(content)
      setDraft('')
      setFile(null)
    } catch (err) {
      setSendError(
        file ? errorMessage(err) : 'Chưa gửi được tin nhắn. Kiểm tra kết nối rồi bấm Gửi lại.',
      )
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

  const togglePin = async (message, isPinned) => {
    setActionError('')
    try {
      if (isPinned) await onUnpin()
      else await onPin(message.id)
    } catch (err) {
      setActionError(errorMessage(err))
    }
  }

  const showPinned = () => {
    if (!pinned) return
    const el = document.getElementById(`msg-${pinned.id}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setHighlightId(pinned.id)
      setTimeout(() => setHighlightId(null), 1600)
    } else {
      setActionError('Tin đã ghim nằm ở phần cũ hơn, cuộn lên để xem.')
    }
  }

  const subtitle = isGroup
    ? state
      ? `${state.members.length} thành viên`
      : 'Nhóm'
    : peerOnline
      ? 'Đang hoạt động'
      : 'Ngoại tuyến'

  return (
    <section className="flex h-full min-w-0 flex-col bg-background">
      <header className="flex items-center gap-3 border-b bg-card px-3 py-2.5 md:px-5">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label="Quay lại danh sách">
          <ArrowLeft />
        </Button>
        <UserAvatar name={conversation.name} group={isGroup} userId={conversation.peerId} showPresence={!isGroup} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{conversation.name}</h2>
          <p className={cn('text-xs', peerOnline && !isGroup ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground')}>
            {subtitle}
          </p>
        </div>
        {isGroup && (
          <Button variant="ghost" size="icon" onClick={onOpenInfo} aria-label="Thông tin nhóm và thành viên">
            <Info />
          </Button>
        )}
      </header>

      {pinned && (
        <div className="flex items-center gap-2 border-b bg-card/80 px-3 py-2 md:px-5">
          <Pin className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <button type="button" onClick={showPinned} className="min-w-0 flex-1 text-left" aria-label="Xem tin nhắn đã ghim">
            <span className="block text-xs font-medium text-primary">Tin nhắn đã ghim</span>
            <span className="block truncate text-sm">
              <span className="font-medium">{pinned.senderName}:</span> {messageSummary(pinned)}
            </span>
          </button>
          <Button variant="ghost" size="sm" onClick={() => togglePin(pinned, true)}>
            Bỏ ghim
          </Button>
        </div>
      )}

      {actionError && (
        <p role="alert" className="flex items-center gap-2 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <span className="flex-1">{actionError}</span>
          <button type="button" onClick={() => setActionError('')} aria-label="Đóng thông báo lỗi">
            <X className="size-4" />
          </button>
        </p>
      )}

      <div className="min-h-0 flex-1">
        <ChatMessageList ref={listRef} onScroll={onScroll} className="gap-0 px-3 md:px-6">
          {thread?.loadingOlder && <p className="text-center text-xs text-muted-foreground">Đang tải tin nhắn cũ…</p>}
          {thread?.olderError && !thread.loadingOlder && (
            <p role="alert" className="text-center text-xs text-muted-foreground">
              Không tải được tin nhắn cũ.{' '}
              <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => loadOlder(true)}>
                Thử lại
              </button>
            </p>
          )}
          {thread && !thread.hasMore && messageCount > 0 && !thread.loading && (
            <p className="text-center text-xs text-muted-foreground">Đây là đầu cuộc trò chuyện</p>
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
            <p className="py-10 text-center text-sm text-muted-foreground">Chưa có tin nhắn nào. Gửi lời chào đầu tiên nhé.</p>
          )}
          {blocks.map((b) =>
            b.type === 'day' ? (
              <div key={b.key} className="flex justify-center">
                <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">{b.label}</span>
              </div>
            ) : (
              <MessageRun
                key={b.key}
                run={b}
                mine={b.senderId === meId}
                isGroup={isGroup}
                conversationId={conversation.id}
                pinnedId={pinned?.id}
                highlightId={highlightId}
                status={myLast && b.items.includes(myLast) ? myLastStatus : null}
                onTogglePin={togglePin}
              />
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
        {file && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border bg-background px-3 py-2 text-sm">
            <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{formatSize(file.size)}</span>
            <button type="button" onClick={() => setFile(null)} aria-label="Bỏ tệp đã chọn" className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-1.5 rounded-2xl border bg-background p-1.5 focus-within:ring-2 focus-within:ring-ring/50">
          <input ref={fileRef} type="file" className="hidden" onChange={pickFile} aria-hidden="true" tabIndex={-1} />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 shrink-0 rounded-xl text-muted-foreground"
            onClick={() => fileRef.current?.click()}
            aria-label="Đính kèm tệp"
            title="Đính kèm tệp (tối đa 10 MB)"
          >
            <Paperclip />
          </Button>
          <ChatInput
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={file ? 'Thêm lời nhắn cho tệp (không bắt buộc)' : `Nhắn tin tới ${conversation.name}`}
            aria-label="Nội dung tin nhắn"
            maxLength={5000}
            rows={1}
            className="field-sizing-content h-auto max-h-40 min-h-10 border-0 bg-transparent px-2 py-2.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          <Button
            type="submit"
            size="icon"
            className="size-10 shrink-0 rounded-xl"
            disabled={(!draft.trim() && !file) || sending}
            aria-label="Gửi"
          >
            <SendHorizontal />
          </Button>
        </div>
        <p className="mt-1.5 hidden px-1 text-xs text-muted-foreground md:block">Enter để gửi, Shift + Enter để xuống dòng</p>
      </form>
    </section>
  )
}
