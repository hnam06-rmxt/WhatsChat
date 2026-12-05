import { useEffect, useState } from 'react'
import { Client } from '@stomp/stompjs'
import { API_URL, api } from './api'

const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws'

export function useChatSocket(token, onChange, onCall) {
  const [connection, setConnection] = useState({ client: null, status: 'connecting', version: 0 })
  const [onlineUsers, setOnlineUsers] = useState(null)

  useEffect(() => {
    if (!token) return
    let active = true
    let presence
    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: { Authorization: 'Bearer ' + token },
      reconnectDelay: 3000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      discardWebsocketOnCommFailure: true,
      onConnect: () => {
        if (!active) return
        presence?.abort()
        presence = new AbortController()
        const { signal } = presence
        let revision = -1
        const apply = (value) => {
          if (signal.aborted || value.revision <= revision) return
          revision = value.revision
          setOnlineUsers(new Set(value.onlineUserIds))
        }
        client.subscribe('/topic/presence', ({ body }) => apply(JSON.parse(body)))
        client.subscribe('/user/queue/conversation-changes', ({ body }) => onChange(JSON.parse(body)))
        client.subscribe('/user/queue/calls', ({ body }) => onCall(JSON.parse(body)))
        api.presence(signal).then(apply).catch(() => {})
        setConnection((old) => ({ client, status: 'online', version: old.version + 1 }))
      },
      onWebSocketClose: () => {
        presence?.abort()
        if (!active) return
        setOnlineUsers(null)
        setConnection((old) => ({ ...old, client: null, status: 'offline' }))
      },
    })
    client.activate()
    return () => {
      active = false
      presence?.abort()
      void client.deactivate()
    }
  }, [token, onChange, onCall])

  return { ...connection, onlineUsers }
}
