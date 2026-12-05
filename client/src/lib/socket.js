import { useEffect, useRef, useState } from 'react'
import { Client } from '@stomp/stompjs'
import { API_URL } from './api'

const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws'
const PRESENCE_TOPIC = '/topic/presence'
const CHANGES_QUEUE = '/user/queue/conversation-changes'

export function useChatSocket(token, conversationIds, handlers) {
  const clientRef = useRef(null)
  const subsRef = useRef(new Map())
  const handlersRef = useRef(handlers)
  const [status, setStatus] = useState('connecting')

  useEffect(() => {
    handlersRef.current = handlers
  }, [handlers])

  useEffect(() => {
    if (!token) return
    const subs = subsRef.current
    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: `Bearer ${token}` },
      reconnectDelay: 3000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      discardWebsocketOnCommFailure: true,
      onConnect: () => {
        subs.clear()
        client.subscribe(PRESENCE_TOPIC, (frame) => handlersRef.current.onPresence?.(JSON.parse(frame.body)))
        client.subscribe(CHANGES_QUEUE, (frame) => handlersRef.current.onConversationChange?.(JSON.parse(frame.body)))
        setStatus('online')
      },
    })
    const markOffline = () => {
      if (clientRef.current === client) setStatus('offline')
    }
    client.onWebSocketClose = markOffline
    client.onStompError = () => {
      markOffline()
      client.forceDisconnect()
    }
    clientRef.current = client
    client.activate()
    const dropConnection = () => client.forceDisconnect()
    window.addEventListener('offline', dropConnection)
    return () => {
      window.removeEventListener('offline', dropConnection)
      subs.clear()
      client.deactivate()
      clientRef.current = null
    }
  }, [token])

  useEffect(() => {
    const client = clientRef.current
    if (!client || status !== 'online') return
    const subs = subsRef.current
    const wanted = new Set(conversationIds)
    for (const [id, sub] of subs) {
      if (!wanted.has(id)) {
        sub.unsubscribe()
        subs.delete(id)
      }
    }
    for (const id of wanted) {
      if (subs.has(id)) continue
      const sub = client.subscribe(`/topic/conversations.${id}`, (frame) => {
        handlersRef.current.onMessage?.(JSON.parse(frame.body))
      })
      subs.set(id, sub)
    }
  }, [conversationIds, status])

  const send = (conversationId, content) => {
    const client = clientRef.current
    if (!client?.connected) return false
    client.publish({ destination: '/app/chat.send', body: JSON.stringify({ conversationId, content }) })
    return true
  }

  const reconnect = () => clientRef.current?.forceDisconnect()

  return { status, send, reconnect }
}
