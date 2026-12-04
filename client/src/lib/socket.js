import { useEffect, useRef, useState } from 'react'
import { Client } from '@stomp/stompjs'
import { API_URL } from './api'

const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws'

export function useChatSocket(token, conversationIds, onMessage) {
  const clientRef = useRef(null)
  const subsRef = useRef(new Map())
  const handlerRef = useRef(onMessage)
  const [status, setStatus] = useState('connecting')

  useEffect(() => {
    handlerRef.current = onMessage
  }, [onMessage])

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
        setStatus('online')
      },
    })
    const markOffline = () => {
      if (clientRef.current === client) setStatus('offline')
    }
    client.onWebSocketClose = markOffline
    client.onStompError = markOffline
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
        handlerRef.current(JSON.parse(frame.body))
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
