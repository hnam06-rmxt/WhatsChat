import { useEffect, useRef, useState } from 'react'
import { Download, Image, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, errorMessage } from '@/lib/api'
import { formatTime } from '@/lib/format'

const TITLES = { SEARCH: 'Tìm tin nhắn', IMAGES: 'Ảnh đã gửi', FILES: 'Tệp đã gửi', LINKS: 'Liên kết đã gửi' }

function messageLinks(content) {
  const links = content.match(/https?:\/\/[^\s<>"']+/gi) ?? []
  return [...new Set(links.map((value) => value.replace(/[.,;:!?)}\]]+$/, '')))].filter((value) => {
    try { return ['https:', 'http:'].includes(new URL(value).protocol) } catch { return false }
  })
}

export default function MessageBrowser({ conversation, kind, removedMessages, onClose }) {
  const [query, setQuery] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState({ items: [], more: false, loading: kind !== 'SEARCH', error: '' })
  const [preview, setPreview] = useState(null)
  const [fileError, setFileError] = useState('')
  const [fileBusy, setFileBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const request = useRef(null)
  const previewUrl = preview?.url
  const visibleItems = page.items.filter(({ id }) => !removedMessages.has(id))

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])
  useEffect(() => {
    if (kind === 'SEARCH' && !term) return
    const controller = new AbortController()
    request.current = controller
    api.browseMessages(conversation.id, kind, term, undefined, controller.signal).then((items) => {
      if (!controller.signal.aborted) setPage({ items, more: items.length === 15, loading: false, error: '' })
    }).catch((error) => {
      if (!controller.signal.aborted) setPage({ items: [], more: false, loading: false, error: errorMessage(error) })
    })
    return () => controller.abort()
  }, [conversation.id, kind, retry, term])

  async function loadMore() {
    const signal = request.current?.signal
    if (!signal || page.loading) return
    setPage((old) => ({ ...old, loading: true, error: '' }))
    try {
      const items = await api.browseMessages(conversation.id, kind, term, page.items.at(-1).id, signal)
      if (!signal.aborted) setPage((old) => ({ items: [...old.items, ...items], more: items.length === 15, loading: false, error: '' }))
    } catch (error) {
      if (!signal.aborted) setPage((old) => ({ ...old, loading: false, error: errorMessage(error) }))
    }
  }

  async function openFile(message, showImage) {
    if (fileBusy) return
    setFileBusy(true)
    setFileError('')
    try {
      const blob = await api.download(conversation.id, message.id)
      const url = URL.createObjectURL(blob)
      if (showImage) {
        setPreview({ url, id: message.id })
      } else {
        const link = document.createElement('a')
        link.href = url
        link.download = message.fileName
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch (error) {
      setFileError(errorMessage(error, 'Không tải được tệp.'))
    } finally {
      setFileBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !fileBusy) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{TITLES[kind]}</DialogTitle>
          <DialogDescription>{conversation.name}</DialogDescription>
        </DialogHeader>
        {kind === 'SEARCH' && <form className="flex gap-2" onSubmit={(e) => {
          e.preventDefault()
          if (!query.trim()) return
          setPage({ items: [], more: false, loading: true, error: '' })
          setTerm(query.trim())
          setRetry((value) => value + 1)
        }}>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={200}
            placeholder="Nội dung hoặc tên tệp" aria-label="Từ khóa tìm tin nhắn" autoFocus />
          <Button type="submit" disabled={!query.trim()}>Tìm</Button>
        </form>}
        {fileError && <p role="alert" className="text-destructive">{fileError}</p>}
        {page.error && <p role="alert" className="text-destructive">
          {page.error} {!page.more && <Button variant="ghost" size="sm" onClick={() => {
            setPage((old) => ({ ...old, error: '', loading: true }))
            setRetry((value) => value + 1)
          }}>Thử lại</Button>}
        </p>}
        {!page.loading && !visibleItems.length && !page.error && (kind !== 'SEARCH' || term) &&
          <p className="text-muted-foreground">Không có kết quả.</p>}
        <ul className="space-y-2">
          {visibleItems.map((message) => (
            <li key={message.id} className="min-w-0 space-y-1 rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {message.senderName} · <time dateTime={message.createdAt} title={message.createdAt}>{formatTime(message.createdAt)}</time>
              </div>
              {kind === 'LINKS' ? messageLinks(message.content).map((link) => (
                <a key={link} href={link} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 break-all text-primary underline">
                  <Link2 className="mt-0.5 size-4 shrink-0" />{link}
                </a>
              )) : message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}
              {message.fileName && kind !== 'LINKS' && <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" className="max-w-full" onClick={() => openFile(message, false)} disabled={fileBusy}>
                  <Download /><span className="min-w-0 truncate">{message.fileName}</span>
                </Button>
                {kind === 'IMAGES' && <Button size="sm" variant="ghost" onClick={() => openFile(message, true)} disabled={fileBusy}>
                  <Image /> Xem ảnh
                </Button>}
              </div>}
              {preview?.id === message.id && <img src={preview.url} alt={message.fileName} className="max-h-80 max-w-full rounded-lg object-contain"
                onError={() => setFileError('Không hiển thị được ảnh này. Bạn có thể tải tệp về.')} />}
            </li>
          ))}
        </ul>
        {page.loading && <p role="status" className="text-muted-foreground">Đang tải…</p>}
        {page.more && <Button variant="outline" disabled={page.loading} onClick={loadMore}>Xem thêm</Button>}
      </DialogContent>
    </Dialog>
  )
}
