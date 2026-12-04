import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ChatWindow, { EmptyChat } from '@/components/chat/ChatWindow'
import NewGroupDialog from '@/components/chat/NewGroupDialog'
import Sidebar from '@/components/chat/Sidebar'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useChatSocket } from '@/lib/socket'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 30
const REFRESH_MS = 15000
const ECHO_TIMEOUT_MS = 5000

function sortConversations(list) {
  return [...list].sort((a, b) => (b.lastMessage?.id ?? 0) - (a.lastMessage?.id ?? 0) || b.id - a.id)
}

function withTime(message) {
  return message.createdAt ? message : { ...message, createdAt: new Date().toISOString() }
}

function mergeMessages(existing, incoming) {
  const byId = new Map(existing.map((m) => [m.id, m]))
  for (const m of incoming) if (!byId.has(m.id)) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

export default function ChatPage({ theme }) {
  const { user, token, logout } = useAuth()
  const [conversations, setConversations] = useState([])
  const [loadingList, setLoadingList] = useState(true)
  const [activeId, setActiveId] = useState(null)
  const [threads, setThreads] = useState({})
  const [groupOpen, setGroupOpen] = useState(false)
  const activeRef = useRef(null)
  const threadsRef = useRef(threads)
  const pendingRef = useRef(new Map())

  useEffect(() => {
    activeRef.current = activeId
  }, [activeId])
  useEffect(() => {
    threadsRef.current = threads
  }, [threads])

  const refreshConversations = useCallback(async () => {
    try {
      const list = await api.conversations()
      setConversations(
        sortConversations(list.map((c) => (c.id === activeRef.current ? { ...c, unread: 0 } : c))),
      )
    } catch {
      // giữ danh sách cũ, lần làm mới sau sẽ thử lại
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    refreshConversations()
    const timer = setInterval(refreshConversations, REFRESH_MS)
    return () => clearInterval(timer)
  }, [refreshConversations])

  const markRead = useCallback((conversationId, messageId) => {
    if (messageId) api.markRead(conversationId, messageId).catch(() => {})
  }, [])

  const handleIncoming = useCallback(
    (raw) => {
      const msg = withTime(raw)
      const isActive = msg.conversationId === activeRef.current
      const mine = msg.senderId === user.id

      setThreads((t) => {
        const thread = t[msg.conversationId]
        if (!thread) return t
        return { ...t, [msg.conversationId]: { ...thread, items: mergeMessages(thread.items, [msg]) } }
      })

      setConversations((list) => {
        const found = list.find((c) => c.id === msg.conversationId)
        if (!found) return list
        const unread = isActive || mine ? 0 : found.unread + (found.lastMessage?.id === msg.id ? 0 : 1)
        return sortConversations(
          list.map((c) => (c.id === msg.conversationId ? { ...c, lastMessage: msg, unread } : c)),
        )
      })

      if (isActive && !mine) markRead(msg.conversationId, msg.id)
      if (mine) pendingRef.current.get(`${msg.conversationId}:${msg.content}`)?.[0]?.(true)
    },
    [user.id, markRead],
  )

  const conversationIds = useMemo(() => conversations.map((c) => c.id), [conversations])
  const socket = useChatSocket(token, conversationIds, handleIncoming)

  const loadThread = useCallback(
    async (id) => {
      setThreads((t) => ({ ...t, [id]: { items: t[id]?.items ?? [], hasMore: false, loading: true } }))
      try {
        const page = (await api.history(id, undefined, PAGE_SIZE)).map(withTime).reverse()
        setThreads((t) => ({
          ...t,
          [id]: { items: mergeMessages(t[id]?.items ?? [], page), hasMore: page.length === PAGE_SIZE, loading: false },
        }))
        markRead(id, page.at(-1)?.id)
      } catch {
        setThreads((t) => ({ ...t, [id]: { ...t[id], loading: false, error: true } }))
      }
    },
    [markRead],
  )

  const prevStatus = useRef(socket.status)
  useEffect(() => {
    if (prevStatus.current === 'offline' && socket.status === 'online') {
      refreshConversations()
      const id = activeRef.current
      setThreads((t) => (id && t[id] ? { [id]: t[id] } : {}))
      if (id) loadThread(id)
    }
    prevStatus.current = socket.status
  }, [socket.status, refreshConversations, loadThread])

  const selectConversation = useCallback(
    (id) => {
      activeRef.current = id
      setActiveId(id)
      setConversations((list) => list.map((c) => (c.id === id ? { ...c, unread: 0 } : c)))
      const thread = threadsRef.current[id]
      if (!thread || thread.error) loadThread(id)
      else markRead(id, thread.items.at(-1)?.id)
    },
    [loadThread, markRead],
  )

  const addConversation = useCallback(
    (conversation) => {
      setConversations((list) =>
        sortConversations([conversation, ...list.filter((c) => c.id !== conversation.id)]),
      )
      selectConversation(conversation.id)
    },
    [selectConversation],
  )

  const openDirect = async (userId) => addConversation(await api.openDirect(userId))
  const createGroup = async (name, memberIds) => addConversation(await api.createGroup(name, memberIds))

  const loadOlder = async () => {
    const id = activeId
    const thread = threads[id]
    if (!thread?.items.length) return
    setThreads((t) => ({ ...t, [id]: { ...t[id], loadingOlder: true } }))
    try {
      const page = (await api.history(id, thread.items[0].id, PAGE_SIZE)).map(withTime)
      setThreads((t) => ({
        ...t,
        [id]: {
          ...t[id],
          items: mergeMessages(t[id].items, page),
          hasMore: page.length === PAGE_SIZE,
          loadingOlder: false,
        },
      }))
    } catch {
      setThreads((t) => ({ ...t, [id]: { ...t[id], loadingOlder: false } }))
    }
  }

  const waitForEcho = (key) =>
    new Promise((resolve) => {
      const pending = pendingRef.current
      const settle = (ok) => {
        clearTimeout(timer)
        const rest = pending.get(key).filter((fn) => fn !== settle)
        if (rest.length) pending.set(key, rest)
        else pending.delete(key)
        resolve(ok)
      }
      const timer = setTimeout(() => settle(false), ECHO_TIMEOUT_MS)
      pending.set(key, [...(pending.get(key) ?? []), settle])
    })

  const send = async (content) => {
    const conversationId = activeId
    if (!socket.send(conversationId, content)) {
      handleIncoming(await api.send(conversationId, content))
      return
    }
    if (await waitForEcho(`${conversationId}:${content}`)) return
    socket.reconnect()
    throw new Error('Không nhận được xác nhận từ máy chủ')
  }

  const active = conversations.find((c) => c.id === activeId)

  return (
    <div className="h-dvh md:p-4 lg:p-6">
      <div className="mx-auto grid h-full max-w-7xl overflow-hidden bg-card md:grid-cols-[22rem_1fr] md:rounded-2xl md:border md:shadow-sm">
        <Sidebar
          me={user}
          conversations={conversations}
          loading={loadingList}
          activeId={activeId}
          status={socket.status}
          theme={theme}
          onSelect={selectConversation}
          onOpenDirect={openDirect}
          onNewGroup={() => setGroupOpen(true)}
          onLogout={logout}
          className={cn(active && 'hidden md:flex')}
        />
        <main className={cn('min-h-0', !active && 'hidden md:block')}>
          {active ? (
            <ChatWindow
              key={active.id}
              conversation={active}
              meId={user.id}
              thread={threads[active.id]}
              onSend={send}
              onLoadOlder={loadOlder}
              onRetry={() => loadThread(active.id)}
              onBack={() => {
                activeRef.current = null
                setActiveId(null)
              }}
            />
          ) : (
            <EmptyChat />
          )}
        </main>
      </div>

      <NewGroupDialog open={groupOpen} onOpenChange={setGroupOpen} meId={user.id} onCreate={createGroup} />
    </div>
  )
}
