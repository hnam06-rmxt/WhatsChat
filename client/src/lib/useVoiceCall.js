import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorMessage } from './api'

function iceServers() {
  const value = import.meta.env.VITE_ICE_SERVERS
  if (!value) return []
  const servers = JSON.parse(value)
  if (!Array.isArray(servers)) throw new Error('Cấu hình máy chủ ICE chưa hợp lệ.')
  return servers
}

function release(room) {
  if (!room) return
  clearTimeout(room.ringTimer)
  clearInterval(room.heartbeat)
  room.stream?.getTracks().forEach((track) => track.stop())
  for (const peer of room.peers.values()) peer.pc.close()
}

export function useVoiceCall() {
  const current = useRef(null)
  const incoming = useRef(null)
  const [view, setView] = useState(null)
  const [invite, setInvite] = useState(null)
  const [error, setError] = useState('')

  const refresh = useCallback((room) => {
    if (current.current !== room) return
    setView({
      conversationId: room.conversationId,
      name: room.name,
      connecting: !room.callId,
      muted: room.muted,
      peers: [...room.peers].map(([id, peer]) => ({ id, state: peer.pc.connectionState, stream: peer.stream })),
    })
  }, [])

  const dismiss = useCallback(() => {
    clearTimeout(incoming.current?.timer)
    incoming.current = null
    setInvite(null)
  }, [])

  const end = useCallback((message = '', remote = false) => {
    const room = current.current
    current.current = null
    release(room)
    if (!remote && room?.callId) void api.leaveCall(room.conversationId, room.callId).catch(() => {})
    setView(null)
    if (message) setError(message)
  }, [])

  const send = useCallback((room, peer, type, data) => {
    if (current.current !== room) return Promise.resolve()
    return api.callSignal(room.conversationId, room.callId, peer, type, data)
  }, [])

  const getPeer = useCallback((room, id) => {
    if (room.peers.has(id)) return room.peers.get(id)
    const pc = new RTCPeerConnection({ iceServers: room.iceServers })
    const peer = { pc, pendingIce: [], stream: null, work: Promise.resolve() }
    room.peers.set(id, peer)
    for (const track of room.stream.getTracks()) pc.addTrack(track, room.stream)
    pc.onicecandidate = ({ candidate }) => {
      if (candidate && room.peers.get(id) === peer) void send(room, id, 'ice', candidate.toJSON()).catch(() => {})
    }
    pc.ontrack = ({ track, streams }) => {
      peer.stream = streams[0] ?? new MediaStream([track])
      refresh(room)
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') clearTimeout(room.ringTimer)
      refresh(room)
    }
    refresh(room)
    return peer
  }, [refresh, send])

  const process = useCallback((room, event) => {
    if (event.type === 'left') {
      const peer = room.peers.get(event.from)
      room.peers.delete(event.from)
      peer?.pc.close()
      refresh(room)
      return
    }
    if (!['offer', 'answer', 'ice'].includes(event.type)) return
    const peer = getPeer(room, event.from)
    peer.work = peer.work.then(async () => {
      if (current.current !== room || room.peers.get(event.from) !== peer) return
      if (event.type === 'ice') {
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(event.data)
        else peer.pendingIce.push(event.data)
        return
      }
      await peer.pc.setRemoteDescription(event.data)
      for (const candidate of peer.pendingIce.splice(0)) {
        await peer.pc.addIceCandidate(candidate).catch(() => {})
      }
      if (event.type === 'offer') {
        await peer.pc.setLocalDescription(await peer.pc.createAnswer())
        await send(room, event.from, 'answer', peer.pc.localDescription.toJSON())
      }
    }).catch(() => {
      if (current.current === room && room.peers.get(event.from) === peer) {
        setError('Không kết nối được âm thanh với một người tham gia.')
      }
    })
  }, [getPeer, refresh, send])

  const onEvent = useCallback((event) => {
    const room = current.current
    if (event.type === 'invite') {
      if (room || incoming.current) return
      const timer = setTimeout(dismiss, 40_000)
      incoming.current = { ...event, timer }
      setInvite(event)
      return
    }
    if (event.type === 'ended' || event.type === 'declined') {
      if (incoming.current?.callId === event.callId) dismiss()
      if (room?.callId === event.callId || (room && !room.callId && room.expected === event.callId)) {
        end(event.type === 'declined' ? 'Người bên kia đã từ chối cuộc gọi.' : 'Cuộc gọi đã kết thúc.', true)
      }
      return
    }
    if (room?.conversationId !== event.conversationId) return
    if (!room.callId && room.queued.length < 100) room.queued.push(event)
    else if (room.callId === event.callId) process(room, event)
  }, [dismiss, end, process])

  const start = useCallback(async (conversation, inviteId) => {
    if (current.current) return
    dismiss()
    setError('')
    const room = {
      conversationId: conversation.id, name: conversation.name, expected: inviteId,
      peers: new Map(), queued: [], muted: false,
    }
    current.current = room
    refresh(room)
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
        throw new Error('Gọi thoại cần trình duyệt hỗ trợ microphone trên localhost hoặc HTTPS.')
      }
      room.iceServers = iceServers()
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      if (current.current !== room) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      room.stream = stream
      const { callId, peers } = await api.joinCall(conversation.id, inviteId)
      if (current.current !== room) {
        void api.leaveCall(conversation.id, callId).catch(() => {})
        return
      }
      room.callId = callId
      room.heartbeat = setInterval(() => {
        void api.keepCallAlive(conversation.id, callId).catch((failure) => {
          if (current.current === room && [403, 404].includes(failure.response?.status)) end(errorMessage(failure))
        })
      }, 15_000)
      room.ringTimer = setTimeout(() => {
        if (current.current === room && ![...room.peers.values()].some((peer) => peer.pc.connectionState === 'connected')) {
          end('Không có người tham gia hoặc không kết nối được âm thanh.')
        }
      }, 40_000)
      refresh(room)
      for (const id of peers) {
        const peer = getPeer(room, id)
        peer.work = peer.work.then(async () => {
          await peer.pc.setLocalDescription(await peer.pc.createOffer())
          await send(room, id, 'offer', peer.pc.localDescription.toJSON())
        }).catch(() => {
          if (current.current === room) setError('Không kết nối được với một người tham gia.')
        })
      }
      for (const event of room.queued.splice(0)) if (event.callId === callId) process(room, event)
    } catch (failure) {
      if (current.current !== room) return
      const message = failure.name === 'NotAllowedError' ? 'Bạn cần cấp quyền microphone để gọi thoại.'
        : failure.name === 'NotFoundError' ? 'Không tìm thấy microphone trên thiết bị này.'
          : failure.response ? errorMessage(failure) : failure.message || 'Không bắt đầu được cuộc gọi.'
      end(message)
    }
  }, [dismiss, end, getPeer, process, refresh, send])

  function decline() {
    const event = incoming.current
    dismiss()
    if (event) void api.declineCall(event.conversationId, event.callId).catch(() => {})
  }

  function toggleMicrophone() {
    const room = current.current
    if (!room?.stream) return
    room.muted = !room.muted
    for (const track of room.stream.getAudioTracks()) track.enabled = !room.muted
    refresh(room)
  }

  useEffect(() => () => {
    const room = current.current
    current.current = null
    release(room)
    if (room?.callId) void api.leaveCall(room.conversationId, room.callId).catch(() => {})
    clearTimeout(incoming.current?.timer)
    incoming.current = null
  }, [])

  return { view, invite, error, onEvent, start, end, decline, toggleMicrophone, clearError: () => setError('') }
}
