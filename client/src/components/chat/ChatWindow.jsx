import { useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, BellOff, Check, CheckCheck, Download, MessagesSquare, Paperclip, Pin, SendHorizontal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ChatBubble, ChatBubbleMessage } from '@/components/ui/chat/chat-bubble'
import { ChatInput } from '@/components/ui/chat/chat-input'
import { ChatMessageList } from '@/components/ui/chat/chat-message-list'
import { dayKey, formatDayLabel, formatTime, toDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { api, errorMessage } from '@/lib/api'
import { useConversation } from '@/lib/useConversation'
import GroupDetails from './GroupDetails'
import ConversationMenu from './ConversationMenu'
import MessageBrowser from './MessageBrowser'
import MessageActions from './MessageActions'
import NicknameDialog from './NicknameDialog'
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

function MessageReceipt({ id, recipients, isGroup }) {
  const seen = recipients.filter(({ lastReadMessageId }) => lastReadMessageId >= id).length
  const delivered = recipients.filter(({ lastReadMessageId, lastDeliveredMessageId }) =>
    Math.max(lastReadMessageId ?? 0, lastDeliveredMessageId ?? 0) >= id,
  ).length
  const Icon = delivered ? CheckCheck : Check
  const label = seen ? 'Đã xem' : delivered ? 'Đã nhận' : 'Đã gửi'
  const count = seen || delivered
  return (
    <span className={cn('inline-flex items-center gap-0.5', seen && 'font-semibold text-primary-foreground')}>
      <Icon className="size-3" aria-hidden="true" />
      {isGroup && count > 0 ? `${label} ${count}/${recipients.length}` : label}
    </span>
  )
}

function MessageRun({ run, mine, isGroup, detail, meId, peerNickname, pinnedId, pinBusy, canReact, onPin, onDownload, onHide, onRecall, onReact }) {
  const count = run.items.length
  const sender = detail?.members.find(({ user }) => user.id === run.senderId)?.user
  const recipients = detail?.members.filter(({ user }) => user.id !== meId) ?? []
  const senderName = !isGroup && peerNickname ? peerNickname : run.senderName
  return (
    <div className={cn('flex flex-col gap-0.5', mine ? 'items-end' : 'items-start')}>
      {!mine && isGroup && <span className="mb-0.5 ml-12 text-xs font-medium text-muted-foreground">{run.senderName}</span>}
      {run.items.map((m, i) => {
        const showAvatar = !mine && i === count - 1
        const pinned = pinnedId === m.id
        return (
          <ChatBubble key={m.id} data-message-id={m.id} variant={mine ? 'sent' : 'received'}
            className="group/message max-w-[85%] md:max-w-[68%]">
            {!mine && (
              <span className={cn('w-8 shrink-0', !showAvatar && 'invisible')} aria-hidden={!showAvatar}>
                {showAvatar && <UserAvatar name={senderName} userId={sender?.id} version={sender?.avatarVersion} size="sm" />}
              </span>
            )}
            <ChatBubbleMessage
              className={cn('px-3.5 py-2 text-[0.9375rem] leading-relaxed', bubbleShape(mine, i, count))}
              title={formatTime(m.createdAt)}
            >
              {m.recalledAt ? <span className="italic opacity-80">Tin nhắn đã được thu hồi</span>
                : m.content && <span className="block whitespace-pre-wrap">{m.content}</span>}
              {!m.recalledAt && m.fileName && (
                <Button type="button" variant={mine ? 'secondary' : 'outline'} size="sm"
                  className="mt-1 max-w-full justify-start" onClick={() => onDownload(m)}>
                  <Download /><span className="min-w-0 truncate">{m.fileName}</span>
                </Button>
              )}
              <div className={cn('mt-0.5 flex flex-wrap items-center justify-end gap-1.5 text-[0.6875rem] tabular-nums',
                mine ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                {i === count - 1 && <time dateTime={m.createdAt}>{formatTime(m.createdAt)}</time>}
                {mine && !m.recalledAt && <MessageReceipt id={m.id} recipients={recipients} isGroup={isGroup} />}
              </div>
              <MessageActions message={m} mine={mine} pinned={pinned && !m.recalledAt} canPin={Boolean(detail)} pinBusy={pinBusy}
                canReact={canReact} onPin={onPin} onHide={onHide} onRecall={onRecall} onReact={onReact} />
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

export default function ChatWindow({ conversation, meId, client, onlineUsers, revision, onChanged, onClosed,
  onBack, onCall, callAvailable, panel, onPanelChange, listenForMessageChanges }) {
  const { id } = conversation
  const historyView = useRef(null)
  const room = useConversation(id, client, revision, historyView, onChanged, onClosed, listenForMessageChanges)
  const { thread, detail } = room
  const fileInput = useRef(null)
  const [draft, setDraft] = useState('')
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [actionError, setActionError] = useState('')
  const [pinBusy, setPinBusy] = useState(false)
  const isGroup = conversation.type === 'GROUP'
  const canSend = isGroup || conversation.contactStatus === 'FRIEND'
  const peer = detail?.members.find(({ user }) => user.id === conversation.peerId)?.user
  const pinned = detail?.pinnedMessage
  const items = thread?.items
  const blocks = useMemo(() => buildBlocks(items ?? []), [items])
  const messageCount = items?.length ?? 0

  const submit = async (e) => {
    e?.preventDefault()
    const content = draft.trim()
    if (!canSend || (!content && !file) || sending) return
    setSending(true)
    setSendError('')
    try {
      await room.send(content, file)
      setDraft((current) => current === draft ? '' : current)
      setFile(null)
    } catch (error) {
      setSendError(errorMessage(error, 'Chưa gửi được tin nhắn.'))
    } finally {
      setSending(false)
    }
  }

  const selectFile = (event) => {
    const chosen = event.currentTarget.files[0]
    event.currentTarget.value = ''
    if (!chosen) return
    if (!chosen.size || chosen.size > 10 * 1024 * 1024) {
      setSendError('Hãy chọn tệp có dung lượng lớn hơn 0 và tối đa 10 MB.')
      return
    }
    setFile(chosen)
    setSendError('')
  }

  async function download(message) {
    setActionError('')
    try {
      const url = URL.createObjectURL(await api.download(id, message.id))
      const link = document.createElement('a')
      link.href = url
      link.download = message.fileName
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setActionError(errorMessage(error, 'Không tải được tệp.'))
    }
  }

  async function togglePin(message) {
    if (pinBusy) return
    setPinBusy(true)
    setActionError('')
    try {
      if (pinned?.id === message.id) await api.unpin(id)
      else await api.pin(id, message.id)
      onChanged(id)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setPinBusy(false)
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
        <UserAvatar name={conversation.name} group={isGroup} userId={conversation.peerId}
          version={peer?.avatarVersion} online={onlineUsers?.has(conversation.peerId)} />
        <div className="min-w-0 grow">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate font-semibold">{conversation.name}</h2>
            {conversation.muted && <BellOff className="size-3.5 shrink-0 text-muted-foreground" aria-label="Đã tắt thông báo" />}
          </div>
          <p className="text-xs text-muted-foreground">
            {isGroup ? (detail ? detail.members.length + ' thành viên' : 'Nhóm')
              : !onlineUsers ? 'Trò chuyện riêng' : onlineUsers.has(conversation.peerId) ? 'Đang hoạt động' : 'Ngoại tuyến'}
          </p>
        </div>
        <ConversationMenu conversation={conversation} openPanel={onPanelChange}
          onCall={onCall} callAvailable={callAvailable} onChanged={onChanged} onClosed={onClosed} />
      </header>
      {pinned && <div className="flex items-center gap-2 border-b bg-accent px-3 py-2 text-sm text-accent-foreground">
        <Pin className="size-4 shrink-0" /><span className="sr-only">Tin nhắn đã ghim</span>
        {pinned.fileName ? <Button size="sm" variant="ghost" className="min-w-0" onClick={() => download(pinned)}>
          <span className="truncate">{pinned.fileName}</span>
        </Button> : <span className="truncate">{pinned.content}</span>}
        <Button size="sm" variant="ghost" className="ml-auto shrink-0" disabled={pinBusy}
          onClick={() => togglePin(pinned)}>Bỏ ghim</Button>
      </div>}
      {(actionError || room.detailError) && <p role="alert" className="px-3 py-2 text-sm text-destructive">
        {actionError || room.detailError}
        {room.detailError && !actionError && <Button size="sm" variant="ghost" onClick={room.reload}>Thử lại</Button>}
      </p>}

      <div className="relative min-h-0 flex-1">
        <ChatMessageList manualScroll className="px-3 md:px-6" ref={historyView} onScroll={room.scroll}>
          {thread?.hasMore && (
            <div className="space-y-1 text-center">
              {thread.olderError && <p role="alert" className="text-sm text-destructive">{thread.olderError}</p>}
              <Button variant="outline" size="sm" onClick={room.loadOlder} disabled={thread.loadingOlder}>
                {thread.loadingOlder ? 'Đang tải…' : 'Xem tin nhắn cũ hơn'}
              </Button>
            </div>
          )}
          {thread?.loading && <p className="text-center text-sm text-muted-foreground">Đang tải tin nhắn…</p>}
          {thread?.error && !thread.loading && (
            <div role="alert" className="py-10 text-center text-sm text-muted-foreground">
              <p>{thread.error}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={room.reload}>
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
              <MessageRun key={b.key} run={b} mine={b.senderId === meId} isGroup={isGroup}
                detail={detail} meId={meId} peerNickname={conversation.peerNickname} pinnedId={pinned?.id} pinBusy={pinBusy}
                canReact={canSend} onPin={togglePin} onDownload={download} onHide={room.hide} onRecall={room.recall} onReact={room.react} />
            ),
          )}
        </ChatMessageList>
        {room.showJump && <Button size="icon" variant="outline" type="button" aria-label="Cuộn xuống tin mới nhất"
          className="absolute right-4 bottom-3 rounded-full shadow-md" onClick={room.jumpToLatest}><ArrowDown /></Button>}
      </div>

      {canSend ? <form onSubmit={submit} className="border-t bg-card px-3 py-3 md:px-5">
        {sendError && (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {sendError}
          </p>
        )}
        {file && <div className="mb-2 flex items-center gap-2 text-sm">
          <span className="min-w-0 truncate">{file.name}</span>
          <Button type="button" size="icon" variant="ghost" disabled={sending} aria-label="Bỏ tệp" onClick={() => setFile(null)}><X /></Button>
        </div>}
        <div className="flex items-end gap-2 rounded-2xl border bg-background p-1.5 focus-within:ring-2 focus-within:ring-ring/50">
          <input ref={fileInput} type="file" hidden onChange={selectFile} />
          <Button type="button" variant="ghost" size="icon" disabled={sending} aria-label="Đính kèm tệp"
            onClick={() => fileInput.current.click()}><Paperclip /></Button>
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
          <Button type="submit" size="icon" className="size-10 shrink-0 rounded-xl" disabled={(!draft.trim() && !file) || sending} aria-label="Gửi">
            <SendHorizontal />
          </Button>
        </div>
        <p className="mt-1.5 hidden px-1 text-xs text-muted-foreground md:block">Enter để gửi, Shift + Enter để xuống dòng</p>
      </form> : <p className="border-t bg-card px-4 py-3 text-center text-sm text-muted-foreground">
        {conversation.contactStatus === 'BLOCKED' ? 'Bạn đã chặn người này.' : conversation.contactStatus === 'OUTGOING'
          ? 'Đang chờ phản hồi lời mời kết bạn.' : 'Hai người cần kết bạn để nhắn tin.'}
      </p>}
      {panel === 'group' && detail && <GroupDetails conversation={conversation} detail={detail} meId={meId}
        onClose={() => onPanelChange(null)} onChanged={onChanged} onDeleted={onClosed} />}
      {panel === 'nickname' && <NicknameDialog conversation={conversation} peer={peer}
        onClose={() => onPanelChange(null)} onChanged={onChanged} />}
      {['SEARCH', 'IMAGES', 'FILES', 'LINKS'].includes(panel) &&
        <MessageBrowser key={panel} conversation={conversation} kind={panel} removedMessages={room.removedMessages} onClose={() => onPanelChange(null)} />}
    </section>
  )
}
