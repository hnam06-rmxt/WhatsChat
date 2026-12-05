import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ChatWindow, { EmptyChat } from '@/components/chat/ChatWindow'
import GroupInfoDialog from '@/components/chat/GroupInfoDialog'
import NewGroupDialog from '@/components/chat/NewGroupDialog'
import ProfileDialog from '@/components/chat/ProfileDialog'
import Sidebar from '@/components/chat/Sidebar'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useChatSocket } from '@/lib/socket'
import { UsersProvider } from '@/lib/users'
import { useUsers } from '@/lib/users-context'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 15
const REFRESH_MS = 30000
const USERS_REFRESH_MS = 60000
const ECHO_TIMEOUT_MS = 5000
const MAX_SOCKET_BYTES = 6000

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

function ChatScreen({ theme }) {
  const { user, token, logout } = useAuth()
  const users = useUsers()
  const { upsert, applyPresence, refreshUsers, refreshPresence } = users
  const [conversations, setConversations] = useState([])
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState(false)
  const [activeId, setActiveId] = useState(null)
  const [threads, setThreads] = useState({})
  const [states, setStates] = useState({})
  const [groupOpen, setGroupOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const activeRef = useRef(null)
  const threadsRef = useRef(threads)
  const conversationsRef = useRef(conversations)
  const pendingRef = useRef(new Map())
  const refreshTimerRef = useRef(null)
  const stateTimersRef = useRef(new Map())
  const stateSeqRef = useRef(new Map())

  useEffect(() => {
    activeRef.current = activeId
  }, [activeId])
  useEffect(() => {
    threadsRef.current = threads
  }, [threads])
  useEffect(() => {
    conversationsRef.current = conversations
  }, [conversations])

  useEffect(() => {
    upsert([user])
  }, [user, upsert])

  const refreshConversations = useCallback(async () => {
    try {
      const list = await api.conversations()
      setConversations(sortConversations(list.map((c) => (c.id === activeRef.current ? { ...c, unread: 0 } : c))))
      setListError(false)
    } catch {
      setListError(true)
    } finally {
      setLoadingList(false)
    }
  }, [])

  const scheduleRefresh = useCallback(() => {
    clearTimeout(refreshTimerRef.current)
    refreshTimerRef.current = setTimeout(refreshConversations, 250)
  }, [refreshConversations])

  useEffect(() => {
    refreshConversations()
    refreshUsers().catch(() => {})
    refreshPresence()
    const listTimer = setInterval(refreshConversations, REFRESH_MS)
    const usersTimer = setInterval(() => refreshUsers().catch(() => {}), USERS_REFRESH_MS)
    return () => {
      clearInterval(listTimer)
      clearInterval(usersTimer)
      clearTimeout(refreshTimerRef.current)
    }
  }, [refreshConversations, refreshUsers, refreshPresence])

  const loadState = useCallback(
    async (id) => {
      const seq = (stateSeqRef.current.get(id) ?? 0) + 1
      stateSeqRef.current.set(id, seq)
      try {
        const state = await api.state(id)
        if (stateSeqRef.current.get(id) !== seq) return
        upsert(state.members.map((m) => m.user))
        setStates((s) => ({ ...s, [id]: state }))
      } catch {
        // trạng thái sẽ được tải lại ở thông báo kế tiếp
      }
    },
    [upsert],
  )

  const scheduleState = useCallback(
    (id) => {
      const timers = stateTimersRef.current
      clearTimeout(timers.get(id))
      timers.set(
        id,
        setTimeout(() => {
          timers.delete(id)
          loadState(id)
        }, 200),
      )
    },
    [loadState],
  )

  const markRead = useCallback((conversationId, messageId) => {
    if (messageId && document.visibilityState === 'visible') api.markRead(conversationId, messageId).catch(() => {})
  }, [])

  useEffect(() => {
    const onVisible = () => {
      const id = activeRef.current
      if (id && document.visibilityState === 'visible') markRead(id, threadsRef.current[id]?.items.at(-1)?.id)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [markRead])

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
        if (found.lastMessage && found.lastMessage.id >= msg.id) return list
        const unread = isActive || mine ? 0 : found.unread + 1
        return sortConversations(list.map((c) => (c.id === msg.conversationId ? { ...c, lastMessage: msg, unread } : c)))
      })

      if (isActive && !mine) markRead(msg.conversationId, msg.id)
      if (mine && !msg.fileName) pendingRef.current.get(`${msg.conversationId}:${msg.content}`)?.[0]?.(true)
    },
    [user.id, markRead],
  )

  const dropConversation = useCallback((id) => {
    const gone = conversationsRef.current.find((c) => c.id === id)
    setConversations((list) => list.filter((c) => c.id !== id))
    setThreads(({ [id]: _t, ...rest }) => rest)
    setStates(({ [id]: _s, ...rest }) => rest)
    if (activeRef.current === id) {
      activeRef.current = null
      setActiveId(null)
      setInfoOpen(false)
      setNotice(gone ? `Bạn không còn ở trong nhóm “${gone.name}”. Nhóm đã bị giải tán hoặc bạn đã được mời ra.` : '')
    }
  }, [])

  const handleConversationChange = useCallback(
    (update) => {
      if (update.closed) {
        dropConversation(update.conversationId)
        return
      }
      scheduleRefresh()
      if (update.conversationId === activeRef.current) scheduleState(update.conversationId)
    },
    [dropConversation, scheduleRefresh, scheduleState],
  )

  const socketHandlers = useMemo(
    () => ({ onMessage: handleIncoming, onPresence: applyPresence, onConversationChange: handleConversationChange }),
    [handleIncoming, applyPresence, handleConversationChange],
  )
  const conversationIds = useMemo(() => conversations.map((c) => c.id), [conversations])
  const socket = useChatSocket(token, conversationIds, socketHandlers)

  const loadThread = useCallback(
    async (id, replace = false) => {
      setThreads((t) => ({ ...t, [id]: { items: t[id]?.items ?? [], hasMore: false, loading: true } }))
      try {
        const page = (await api.history(id, undefined, PAGE_SIZE)).map(withTime).reverse()
        setThreads((t) => ({
          ...t,
          [id]: {
            items: replace ? page : mergeMessages(t[id]?.items ?? [], page),
            hasMore: page.length === PAGE_SIZE,
            loading: false,
          },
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
      refreshPresence()
      const id = activeRef.current
      setThreads((t) => (id && t[id] ? { [id]: t[id] } : {}))
      if (id) {
        loadThread(id, true)
        loadState(id)
      }
    }
    prevStatus.current = socket.status
  }, [socket.status, refreshConversations, refreshPresence, loadThread, loadState])

  const selectConversation = useCallback(
    (id) => {
      activeRef.current = id
      setActiveId(id)
      setNotice('')
      setConversations((list) => list.map((c) => (c.id === id ? { ...c, unread: 0 } : c)))
      const thread = threadsRef.current[id]
      if (!thread || thread.error) loadThread(id)
      else markRead(id, thread.items.at(-1)?.id)
      loadState(id)
    },
    [loadThread, loadState, markRead],
  )

  const addConversation = useCallback(
    (conversation) => {
      setConversations((list) => sortConversations([conversation, ...list.filter((c) => c.id !== conversation.id)]))
      selectConversation(conversation.id)
    },
    [selectConversation],
  )

  const openDirect = async (userId) => addConversation(await api.openDirect(userId))
  const createGroup = async (name, memberIds) => addConversation(await api.createGroup(name, memberIds))

  const loadingOlderRef = useRef(false)
  const loadOlder = async () => {
    const id = activeId
    const thread = threads[id]
    if (!thread?.items.length || loadingOlderRef.current) return
    loadingOlderRef.current = true
    setThreads((t) => ({ ...t, [id]: { ...t[id], loadingOlder: true, olderError: false } }))
    try {
      const page = (await api.history(id, thread.items[0].id, PAGE_SIZE)).map(withTime)
      setThreads((t) =>
        t[id]
          ? {
              ...t,
              [id]: { ...t[id], items: mergeMessages(t[id].items, page), hasMore: page.length === PAGE_SIZE, loadingOlder: false },
            }
          : t,
      )
    } catch {
      setThreads((t) => (t[id] ? { ...t, [id]: { ...t[id], loadingOlder: false, olderError: true } } : t))
    } finally {
      loadingOlderRef.current = false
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
    const tooBig = new TextEncoder().encode(JSON.stringify({ conversationId, content })).length > MAX_SOCKET_BYTES
    if (tooBig || !socket.send(conversationId, content)) {
      handleIncoming(await api.send(conversationId, content))
      return
    }
    if (await waitForEcho(`${conversationId}:${content}`)) return
    socket.reconnect()
    throw new Error('Không nhận được xác nhận từ máy chủ')
  }

  const sendFile = async (file, content) => handleIncoming(await api.sendFile(activeId, file, content))

  const pin = async (messageId) => {
    await api.pin(activeId, messageId)
    loadState(activeId)
  }
  const unpin = async () => {
    await api.unpin(activeId)
    loadState(activeId)
  }

  const active = conversations.find((c) => c.id === activeId)

  return (
    <div className="h-dvh md:p-4 lg:p-6">
      <div className="mx-auto grid h-full max-w-7xl overflow-hidden bg-card md:grid-cols-[22rem_1fr] md:rounded-2xl md:border md:shadow-sm">
        <Sidebar
          me={user}
          conversations={conversations}
          loading={loadingList}
          loadError={listError && conversations.length === 0}
          onRetryList={refreshConversations}
          activeId={activeId}
          status={socket.status}
          theme={theme}
          onSelect={selectConversation}
          onOpenDirect={openDirect}
          onNewGroup={() => setGroupOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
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
              state={states[active.id]}
              onSend={send}
              onSendFile={sendFile}
              onLoadOlder={loadOlder}
              onRetry={() => loadThread(active.id)}
              onOpenInfo={() => setInfoOpen(true)}
              onPin={pin}
              onUnpin={unpin}
              onBack={() => {
                activeRef.current = null
                setActiveId(null)
              }}
            />
          ) : (
            <EmptyChat notice={notice} onDismissNotice={() => setNotice('')} />
          )}
        </main>
      </div>

      <NewGroupDialog open={groupOpen} onOpenChange={setGroupOpen} meId={user.id} onCreate={createGroup} />
      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
      {active?.type === 'GROUP' && (
        <GroupInfoDialog
          open={infoOpen}
          onOpenChange={setInfoOpen}
          conversation={active}
          state={states[active.id]}
          meId={user.id}
          onChanged={() => loadState(active.id)}
          onDissolved={() => {
            dropConversation(active.id)
            setNotice(`Đã giải tán nhóm “${active.name}”.`)
          }}
        />
      )}
    </div>
  )
}

export default function ChatPage(props) {
  return (
    <UsersProvider>
      <ChatScreen {...props} />
    </UsersProvider>
  )
}
