import { useState } from 'react'
import { LogOut, Moon, Search, Sun, UsersRound, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { errorMessage } from '@/lib/api'
import { useUserSearch } from '@/lib/useUserSearch'
import { cn } from '@/lib/utils'
import ConversationItem from './ConversationItem'
import UserAvatar from './UserAvatar'

function IconButton({ label, onClick, children }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" onClick={onClick} aria-label={label}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

const STATUS = {
  online: { text: 'Đã kết nối', dot: 'bg-emerald-500' },
  connecting: { text: 'Đang kết nối…', dot: 'bg-amber-500' },
  offline: { text: 'Mất kết nối, đang thử lại…', dot: 'bg-destructive' },
}

export default function Sidebar({
  me,
  conversations,
  loading,
  activeId,
  status,
  theme,
  onSelect,
  onOpenDirect,
  onNewGroup,
  onLogout,
  className,
}) {
  const [query, setQuery] = useState('')
  const search = useUserSearch(query, me.id)
  const conn = STATUS[status] || STATUS.connecting

  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState('')

  const pickUser = async (user) => {
    if (opening) return
    setOpening(true)
    setOpenError('')
    try {
      await onOpenDirect(user.id)
      setQuery('')
    } catch (err) {
      setOpenError(errorMessage(err))
    } finally {
      setOpening(false)
    }
  }

  return (
    <aside className={cn('flex h-full flex-col border-r bg-card', className)}>
      <header className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <h1 className="text-xl font-bold tracking-tight">WhatsChat</h1>
        <div className="flex items-center">
          <IconButton label="Tạo nhóm" onClick={onNewGroup}>
            <UsersRound />
          </IconButton>
          <IconButton
            label={theme.theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            onClick={theme.toggle}
          >
            {theme.theme === 'dark' ? <Sun /> : <Moon />}
          </IconButton>
        </div>
      </header>

      <div className="px-4 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm người để nhắn tin"
            aria-label="Tìm người để nhắn tin"
            className="h-10 rounded-full bg-muted pr-9 pl-9"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xoá tìm kiếm"
              className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="Danh sách trò chuyện">
        {search.active ? (
          <div className="space-y-1">
            <p className="px-3 py-1 text-xs font-medium text-muted-foreground">Kết quả tìm kiếm</p>
            {openError && (
              <p role="alert" className="mx-1 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {openError}
              </p>
            )}
            {search.loading && <p className="px-3 py-2 text-sm text-muted-foreground">Đang tìm…</p>}
            {!search.loading && search.results.length === 0 && (
              <p className="px-3 py-2 text-sm text-muted-foreground">Không có ai khớp với “{query.trim()}”.</p>
            )}
            {search.results.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => pickUser(u)}
                disabled={opening}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <UserAvatar name={u.displayName} />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{u.displayName}</span>
                  <span className="block truncate text-sm text-muted-foreground">@{u.username}</span>
                </span>
              </button>
            ))}
          </div>
        ) : loading ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">Đang tải cuộc trò chuyện…</p>
        ) : conversations.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Chưa có cuộc trò chuyện nào</p>
            <p className="mt-1">Gõ tên một người ở ô tìm kiếm phía trên để bắt đầu nhắn tin.</p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {conversations.map((c) => (
              <ConversationItem
                key={c.id}
                conversation={c}
                meId={me.id}
                active={c.id === activeId}
                onSelect={onSelect}
              />
            ))}
          </div>
        )}
      </nav>

      <footer className="flex items-center gap-3 border-t px-4 py-3">
        <UserAvatar name={me.displayName} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{me.displayName}</p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
            <span className={cn('size-2 rounded-full', conn.dot)} aria-hidden="true" />
            {conn.text}
          </p>
        </div>
        <IconButton label="Đăng xuất" onClick={onLogout}>
          <LogOut />
        </IconButton>
      </footer>
    </aside>
  )
}
