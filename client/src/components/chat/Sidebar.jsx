import { useState } from 'react'
import { LogOut, Moon, Search, Sun, UsersRound, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import ConversationItem from './ConversationItem'
import UserAvatar from './UserAvatar'
import UserDirectory from './UserDirectory'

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

const TABS = [
  { key: 'chats', label: 'Trò chuyện', placeholder: 'Tìm cuộc trò chuyện' },
  { key: 'groups', label: 'Nhóm', placeholder: 'Tìm nhóm' },
  { key: 'people', label: 'Mọi người', placeholder: 'Tìm theo tên hoặc tên đăng nhập' },
]

const normalize = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export default function Sidebar({
  me,
  conversations,
  loading,
  loadError,
  onRetryList,
  activeId,
  status,
  theme,
  onSelect,
  onOpenDirect,
  onNewGroup,
  onOpenProfile,
  onLogout,
  className,
}) {
  const [tab, setTab] = useState('chats')
  const [query, setQuery] = useState('')
  const conn = STATUS[status] || STATUS.connecting
  const current = TABS.find((t) => t.key === tab)

  const q = normalize(query.trim())
  const shown = conversations
    .filter((c) => tab !== 'groups' || c.type === 'GROUP')
    .filter((c) => !q || normalize(c.name || '').includes(q))

  const openDirect = async (userId) => {
    await onOpenDirect(userId)
    setQuery('')
    setTab('chats')
  }

  return (
    <aside className={cn('flex h-full min-h-0 flex-col border-r bg-card', className)}>
      <header className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <h1 className="text-xl font-bold tracking-tight">WhatsChat</h1>
        <div className="flex items-center">
          <IconButton label="Tạo nhóm" onClick={onNewGroup}>
            <UsersRound />
          </IconButton>
          <IconButton label={theme.theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'} onClick={theme.toggle}>
            {theme.theme === 'dark' ? <Sun /> : <Moon />}
          </IconButton>
        </div>
      </header>

      <div className="space-y-3 px-4 pb-3">
        <div role="tablist" aria-label="Chọn danh sách" className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls="sidebar-panel"
              onClick={() => {
                setTab(t.key)
                setQuery('')
              }}
              className={cn(
                'rounded-full px-2 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                tab === t.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={current.placeholder}
            aria-label={current.placeholder}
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

      <nav
        id="sidebar-panel"
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-2"
        aria-label="Danh sách trò chuyện"
      >
        {tab === 'people' ? (
          <UserDirectory query={query} meId={me.id} onOpenDirect={openDirect} />
        ) : loading ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">Đang tải cuộc trò chuyện…</p>
        ) : loadError ? (
          <div role="alert" className="px-4 py-10 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Không tải được danh sách trò chuyện</p>
            <button type="button" className="mt-2 font-medium text-primary underline-offset-2 hover:underline" onClick={onRetryList}>
              Thử lại
            </button>
          </div>
        ) : shown.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            {query ? (
              <p>Không có kết quả khớp với “{query.trim()}”.</p>
            ) : tab === 'groups' ? (
              <>
                <p className="font-medium text-foreground">Bạn chưa tham gia nhóm nào</p>
                <p className="mt-1">Bấm biểu tượng tạo nhóm ở trên để lập nhóm từ 3 người.</p>
              </>
            ) : (
              <>
                <p className="font-medium text-foreground">Chưa có cuộc trò chuyện nào</p>
                <p className="mt-1">Mở tab Mọi người và chọn một người để bắt đầu nhắn tin.</p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-0.5">
            {shown.map((c) => (
              <ConversationItem key={c.id} conversation={c} meId={me.id} active={c.id === activeId} onSelect={onSelect} />
            ))}
          </div>
        )}
      </nav>

      <footer className="flex items-center gap-1 border-t px-2 py-2">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label="Mở hồ sơ cá nhân"
        >
          <UserAvatar name={me.displayName} userId={me.id} avatarVersion={me.avatarVersion ?? null} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{me.displayName}</span>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
              <span className={cn('size-2 rounded-full', conn.dot)} aria-hidden="true" />
              {conn.text}
            </span>
          </span>
        </button>
        <IconButton label="Đăng xuất" onClick={onLogout}>
          <LogOut />
        </IconButton>
      </footer>
    </aside>
  )
}
