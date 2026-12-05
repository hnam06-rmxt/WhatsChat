import { useEffect, useRef } from 'react'
import { Mic, MicOff, Phone, PhoneOff, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

function RemoteAudio({ stream }) {
  const ref = useRef(null)
  useEffect(() => {
    const audio = ref.current
    audio.srcObject = stream
    void audio.play().catch(() => {})
    return () => { audio.srcObject = null }
  }, [stream])
  return <audio ref={ref} autoPlay />
}

export default function VoiceCallPanel({ call, conversations }) {
  const { view, invite, error } = call
  const conversation = invite && conversations.find(({ id }) => id === invite.conversationId)
  if (!view && !invite && !error) return null

  const connected = view?.peers.filter(({ state }) => state === 'connected').length ?? 0
  return (
    <section aria-label="Cuộc gọi thoại" className="fixed inset-x-3 bottom-3 z-40 ml-auto max-w-sm space-y-3 rounded-xl border bg-card p-4 shadow-lg sm:right-5">
      {view && <>
        <p className="font-semibold">{view.name}</p>
        <p role="status" className="text-sm text-muted-foreground">
          {view.connecting ? 'Đang mở microphone…' : connected ? `Đang gọi · ${connected + 1} người`
            : view.peers.length ? 'Đang kết nối âm thanh…' : 'Đang chờ người tham gia…'}
        </p>
        {view.peers.filter(({ stream }) => stream).map(({ id, stream }) => <RemoteAudio key={id} stream={stream} />)}
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={view.connecting} onClick={call.toggleMicrophone}>
            {view.muted ? <MicOff /> : <Mic />}{view.muted ? 'Bật mic' : 'Tắt mic'}
          </Button>
          <Button variant="destructive" size="sm" onClick={() => call.end()}><PhoneOff /> Kết thúc</Button>
        </div>
      </>}
      {!view && invite && <>
        <p role="status" className="font-semibold">Cuộc gọi đến</p>
        <p className="text-sm">{conversation?.name ?? 'Cuộc trò chuyện'}</p>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => call.start(conversation ?? { id: invite.conversationId, name: 'Cuộc gọi thoại' }, invite.callId)}>
            <Phone /> Tham gia
          </Button>
          <Button variant="outline" size="sm" onClick={call.decline}><PhoneOff /> Từ chối</Button>
        </div>
      </>}
      {error && <div className="flex items-center gap-2">
        <p role="status" className="grow text-sm text-muted-foreground">{error}</p>
        <Button variant="ghost" size="icon-sm" onClick={call.clearError} aria-label="Đóng thông báo cuộc gọi"><X /></Button>
      </div>}
    </section>
  )
}
