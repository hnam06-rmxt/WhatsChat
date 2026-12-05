import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useMatch, useOutlet } from 'react-router-dom'
import ChatWindow, { EmptyChat } from '@/components/chat/ChatWindow'
import ContactsDialog from '@/components/chat/ContactsDialog'
import NewGroupDialog from '@/components/chat/NewGroupDialog'
import Sidebar from '@/components/chat/Sidebar'
import VoiceCallPanel from '@/components/chat/VoiceCallPanel'
import { Button } from '@/components/ui/button'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useChatSocket } from '@/lib/socket'
import { useVoiceCall } from '@/lib/useVoiceCall'
import { cn } from '@/lib/utils'

function sortConversations(list) {
  return [...list].sort((a, b) => (b.pinnedAt ? Date.parse(b.pinnedAt) : 0) - (a.pinnedAt ? Date.parse(a.pinnedAt) : 0)
    || (b.lastMessage?.id ?? 0) - (a.lastMessage?.id ?? 0) || b.id - a.id)
}

export default function ChatPage({ theme }) {
  const { user, token, logout } = useAuth()
  const outlet = useOutlet()
  const profile = Boolean(useMatch('/profile'))
  const [conversations, setConversations] = useState([])
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState('')
  const [listRevision, setListRevision] = useState(0)
  const [revisions, setRevisions] = useState(new Map())
  const [activeId, setActiveId] = useState(null)
  const [activePanel, setActivePanel] = useState(null)
  const [groupOpen, setGroupOpen] = useState(false)
  const [contacts, setContacts] = useState([])
  const [contactsOpen, setContactsOpen] = useState(false)
  const [contactsError, setContactsError] = useState('')
  const [contactRevision, setContactRevision] = useState(0)
  const [notice, setNotice] = useState(null)
  const delivered = useRef(new Map())
  const lastMessages = useRef(null)
  const messageListeners = useRef(new Map())
  const meId = user.id
  const call = useVoiceCall()
  const { onEvent: onCall, end: endCall } = call

  const refresh = useCallback((id) => {
    setListRevision((revision) => revision + 1)
    if (id != null) setRevisions((old) => new Map(old).set(id, (old.get(id) ?? 0) + 1))
  }, [])

  const closeConversation = useCallback((id) => {
    delivered.current.delete(id)
    setActiveId((current) => current === id ? null : current)
    setNotice((current) => current?.id === id ? null : current)
    refresh()
  }, [refresh])

  const listenForMessageChanges = useCallback((id, listener) => {
    messageListeners.current.set(id, listener)
    return () => {
      if (messageListeners.current.get(id) === listener) messageListeners.current.delete(id)
    }
  }, [])

  const onChange = useCallback((update) => {
    const { conversationId, closed, messageId, messageAction } = update
    if (messageId != null) {
      messageListeners.current.get(conversationId)?.(update)
      if (messageAction === 'REACTION') return
      setNotice((current) => current?.id === conversationId && current.lastMessage?.id === messageId ? null : current)
    }
    if (conversationId == null) {
      setContactRevision((value) => value + 1)
      refresh()
    } else if (closed) closeConversation(conversationId)
    else refresh(conversationId)
  }, [closeConversation, refresh])

  const socket = useChatSocket(token, onChange, onCall)

  const refreshContacts = useCallback(() => {
    setContactRevision((value) => value + 1)
    refresh()
  }, [refresh])

  useEffect(() => {
    const controller = new AbortController()
    api.contacts(controller.signal).then((list) => {
      if (controller.signal.aborted) return
      setContacts(list)
      setContactsError('')
    }).catch((error) => {
      if (!controller.signal.aborted) setContactsError(errorMessage(error))
    })
    return () => controller.abort()
  }, [contactRevision, socket.version])

  useEffect(() => {
    const controller = new AbortController()
    api.conversations(controller.signal).then((list) => {
      if (controller.signal.aborted) return
      const sorted = sortConversations(list)
      setConversations(sorted)
      setListError('')
      const previousMessages = lastMessages.current
      lastMessages.current = new Map(list.map((row) => [row.id, row.lastMessage?.id ?? 0]))
      if (previousMessages) {
        const incoming = sorted.find(({ id, lastMessage, muted, unread }) =>
          unread > 0 && !muted && !lastMessage?.recalledAt
          && lastMessage?.senderId !== meId && lastMessage?.id > (previousMessages.get(id) ?? 0)
          && (profile || id !== activeId || document.visibilityState !== 'visible' || !document.hasFocus()),
        )
        if (incoming) setNotice(incoming)
      }
      for (const { id, lastMessage, lastDeliveredMessageId } of list) {
        if (!lastMessage || lastMessage.senderId === meId) continue
        const previous = Math.max(lastDeliveredMessageId ?? 0, delivered.current.get(id) ?? 0)
        if (lastMessage.id <= previous) continue
        delivered.current.set(id, lastMessage.id)
        api.markDelivered(id, lastMessage.id).catch(() => {
          if (delivered.current.get(id) === lastMessage.id) delivered.current.delete(id)
        })
      }
    }).catch((error) => {
      if (!controller.signal.aborted) setListError(errorMessage(error))
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingList(false)
    })
    return () => controller.abort()
  }, [listRevision, socket.version, meId, activeId, profile])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 5_000)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const onFocus = () => refreshContacts()
    window.addEventListener('focus', onFocus)
    const timer = socket.status === 'online' ? null : setInterval(onFocus, 15000)
    return () => {
      window.removeEventListener('focus', onFocus)
      if (timer) clearInterval(timer)
    }
  }, [refreshContacts, socket.status])

  const callId = call.view?.conversationId
  useEffect(() => {
    if (callId == null || loadingList) return
    const room = conversations.find(({ id }) => id === callId)
    if (!room || (room.type === 'DIRECT' && room.contactStatus !== 'FRIEND')) {
      endCall('Cuộc gọi đã kết thúc vì quyền tham gia thay đổi.')
    }
  }, [callId, conversations, endCall, loadingList])

  function addConversation(conversation) {
    setConversations((list) => sortConversations([conversation, ...list.filter((c) => c.id !== conversation.id)]))
    setActiveId(conversation.id)
    setActivePanel(null)
    refresh(conversation.id)
  }

  function openConversation(id, panel = null) {
    setActiveId(id)
    setActivePanel(panel)
    if (conversations.some((conversation) => conversation.id === id && conversation.hidden)) {
      void api.reopenChat(id).then(() => refresh(id)).catch((error) => setListError(errorMessage(error)))
    }
  }

  async function openDirect(userId) {
    const conversation = await api.openDirect(userId)
    addConversation(conversation.hidden ? await api.reopenChat(conversation.id) : conversation)
  }

  async function pinFriend(userId) {
    const conversation = await api.openDirect(userId)
    await api.pinChat(conversation.id, true)
    refresh(conversation.id)
  }

  const active = conversations.find((c) => c.id === activeId)
  const floatingPanels = <>
    {notice && !call.view && !call.invite && <div role="status" className="fixed bottom-4 right-4 z-30 max-w-xs rounded-lg border bg-card p-3 shadow-lg">
      <p className="break-words text-sm font-medium">{notice.name}</p>
      <p className="line-clamp-2 break-words text-sm text-muted-foreground">{notice.lastMessage.content || notice.lastMessage.fileName}</p>
      <Button size="sm" variant="ghost" asChild><Link to="/" onClick={() => {
        openConversation(notice.id)
        setNotice(null)
      }}>Mở cuộc trò chuyện</Link></Button>
    </div>}
    <VoiceCallPanel call={call} conversations={conversations} />
  </>
  if (profile) return <>{outlet}{floatingPanels}</>

  return (
    <div className="grid h-dvh w-full overflow-hidden bg-card md:grid-cols-[22rem_minmax(0,1fr)]">
      <Sidebar me={user} conversations={conversations} loading={loadingList} listError={listError}
        activeId={activeId} status={socket.status} theme={theme} onlineUsers={socket.onlineUsers}
        onSelect={openConversation} onOpenDirect={openDirect} onPinFriend={pinFriend}
        onCall={call.start} callAvailable={socket.status === 'online' && !call.view}
        onChanged={refresh} onClosed={closeConversation}
        contacts={contacts} contactsError={contactsError} onContacts={() => setContactsOpen(true)}
        onNewGroup={() => setGroupOpen(true)} onLogout={logout} onRetry={refreshContacts}
        className={cn(active && 'hidden md:flex')} />
      <main className={cn('min-h-0 min-w-0', !active && 'hidden md:block')}>
        {active ? <ChatWindow key={active.id + ':' + socket.version} conversation={active} meId={user.id}
          client={socket.client} onlineUsers={socket.onlineUsers} revision={revisions.get(active.id) ?? 0}
          onChanged={refresh} onClosed={closeConversation} onBack={() => setActiveId(null)}
          panel={activePanel} onPanelChange={setActivePanel} listenForMessageChanges={listenForMessageChanges}
          onCall={() => call.start(active)} callAvailable={socket.status === 'online' && !call.view} /> : <EmptyChat />}
      </main>
      <NewGroupDialog open={groupOpen} onOpenChange={setGroupOpen} meId={user.id}
        onCreate={async (name, memberIds) => addConversation(await api.createGroup(name, memberIds))} />
      {contactsOpen && <ContactsDialog contacts={contacts} onClose={() => setContactsOpen(false)} onChanged={refreshContacts} />}
      {floatingPanels}
    </div>
  )
}
