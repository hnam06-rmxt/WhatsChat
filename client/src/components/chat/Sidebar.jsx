import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ellipsis, LogOut, Moon, Pin, Search, Sun, UserPlus, UsersRound, X } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { errorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import ConversationItem from './ConversationItem'
import ConversationMenu from './ConversationMenu'
import UserAvatar from './UserAvatar'

function IconButton({ label, onClick, children }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button className="relative" variant="ghost" size="icon" onClick={onClick} aria-label={label}>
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
  listError,
  onlineUsers,
  activeId,
  status,
  theme,
  onSelect,
  onOpenDirect,
  onPinFriend,
  onCall,
  callAvailable,
  onChanged,
  onClosed,
  onNewGroup,
  onContacts,
  contacts,
  contactsError,
  onLogout,
  onRetry,
  className,
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const conn = STATUS[status] || STATUS.connecting

  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState('')
  const term = query.trim().toLocaleLowerCase('vi')
  const visibleConversations = conversations.filter((c) =>
    (filter === 'groups' ? c.type === 'GROUP' : !c.hidden) && c.name.toLocaleLowerCase('vi').includes(term))
  const directChats = new Map(conversations.filter(({ peerId }) => peerId != null).map((c) => [c.peerId, c]))
  const pinnedFriends = new Map(conversations.filter(({ pinnedAt, peerId }) => pinnedAt && peerId != null)
    .map((c, index) => [c.peerId, index]))
  const friends = contacts.filter(({ user, status }) => status === 'FRIEND'
    && ((directChats.get(user.id)?.name ?? user.displayName).toLocaleLowerCase('vi').includes(term)
      || user.displayName.toLocaleLowerCase('vi').includes(term) || user.username.includes(term)))
    .sort((a, b) => (pinnedFriends.get(a.user.id) ?? Number.MAX_SAFE_INTEGER)
      - (pinnedFriends.get(b.user.id) ?? Number.MAX_SAFE_INTEGER))
  const incoming = contacts.filter(({ status }) => status === 'INCOMING').length

  const pickUser = async (user, action = onOpenDirect) => {
    if (opening) return
    setOpening(true)
    setOpenError('')
    try {
      await action(user.id)
      setQuery('')
    } catch (err) {
      setOpenError(errorMessage(err))
    } finally {
      setOpening(false)
    }
  }

  function menu(conversation) {
    return <ConversationMenu conversation={conversation} sidebar
      openPanel={(panel) => onSelect(conversation.id, panel)} onCall={() => onCall(conversation)}
      callAvailable={callAvailable} onChanged={onChanged} onClosed={onClosed} />
  }

  return (
    <aside className={cn('flex h-full flex-col border-r bg-card', className)}>
      <header className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <h1 className="text-xl font-bold tracking-tight">WhatsChat</h1>
        <div className="flex items-center">
          <IconButton label={incoming ? `Kết bạn (${incoming} lời mời)` : 'Kết bạn'} onClick={onContacts}>
            <UserPlus />{incoming > 0 && <span className="absolute right-0.5 top-0.5 size-2 rounded-full bg-primary" />}
          </IconButton>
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
            onChange={(e) => { setQuery(e.target.value); setOpenError('') }}
            placeholder={filter === 'people' ? 'Tìm bạn bè' : 'Tìm cuộc trò chuyện'}
            aria-label={filter === 'people' ? 'Tìm bạn bè' : 'Tìm cuộc trò chuyện'}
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

      <div className="flex gap-1 px-4 pb-2" aria-label="Lọc cuộc trò chuyện">
        {[['all', 'Tất cả'], ['groups', 'Nhóm'], ['people', 'Bạn bè']].map(([value, label]) => (
          <Button key={value} size="sm" variant={filter === value ? 'secondary' : 'ghost'}
            aria-pressed={filter === value} onClick={() => { setFilter(value); setQuery(''); setOpenError('') }}>
            {label}
          </Button>
        ))}
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="Danh sách trò chuyện">
        {filter === 'people' ? (
          <div className="space-y-1">
            {openError && (
              <p role="alert" className="mx-1 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {openError}
              </p>
            )}
            {contactsError && <p role="alert" className="px-3 text-sm text-destructive">
              {contactsError} <Button size="sm" variant="ghost" onClick={onRetry}>Thử lại</Button>
            </p>}
            {!contactsError && friends.length === 0 && (
              <p className="px-3 py-2 text-sm text-muted-foreground">{term ? 'Không tìm thấy bạn bè.' : 'Bạn chưa có bạn bè.'}</p>
            )}
            {friends.map(({ user: u }) => {
              const conversation = directChats.get(u.id)
              const name = conversation?.name ?? u.displayName
              return (
                <div key={u.id} className="flex items-center gap-1 rounded-xl pr-2 hover:bg-muted">
                  <button type="button" onClick={() => pickUser(u)} disabled={opening}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-2.5 pl-3 text-left focus-visible:ring-2 focus-visible:ring-ring">
                    <UserAvatar name={name} userId={u.id} version={u.avatarVersion} online={onlineUsers?.has(u.id)} />
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-1 font-medium">
                        {conversation?.pinnedAt && <Pin aria-label="Đã ghim" className="size-3 shrink-0" />}
                        <span className="truncate">{name}</span>
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">@{u.username}</span>
                    </span>
                  </button>
                  {conversation ? menu(conversation) : <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                      <Button variant="ghost" size="icon" className="size-8 shrink-0" disabled={opening}
                        aria-label={`Tùy chọn ${name}`}><Ellipsis /></Button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content align="end" className="z-40 rounded-lg border bg-popover p-1.5 shadow-lg">
                        <DropdownMenu.Item onSelect={() => pickUser(u, onPinFriend)}
                          className="flex items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-accent">
                          <Pin className="size-4" /> Ghim bạn bè
                        </DropdownMenu.Item>
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root>}
                </div>
              )
            })}
          </div>
        ) : loading ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">Đang tải cuộc trò chuyện…</p>
        ) : listError && !visibleConversations.length ? (
          <p role="alert" className="px-3 text-sm text-destructive">
            {listError} <Button variant="ghost" size="sm" onClick={onRetry}>Thử lại</Button>
          </p>
        ) : visibleConversations.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">{term ? 'Không tìm thấy cuộc trò chuyện' : filter === 'groups' ? 'Bạn chưa tham gia nhóm nào' : 'Chưa có cuộc trò chuyện nào'}</p>
            {!term && filter === 'all' && <Button variant="ghost" size="sm" onClick={onContacts}>Tìm và kết bạn</Button>}
          </div>
        ) : (
          <div className="space-y-0.5">
            {visibleConversations.map((c) => (
              <ConversationItem
                key={c.id}
                conversation={c}
                meId={me.id}
                active={c.id === activeId}
                online={onlineUsers?.has(c.peerId)}
                onSelect={onSelect}
                menu={menu(c)}
              />
            ))}
          </div>
        )}
      </nav>

      <footer className="flex items-center gap-3 border-t px-4 py-3">
        <Link to="/profile" aria-label="Mở hồ sơ" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-2">
          <UserAvatar name={me.displayName} userId={me.id} version={me.avatarVersion} size="sm" />
          <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{me.displayName}</p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
            <span className={cn('size-2 rounded-full', conn.dot)} aria-hidden="true" />
            {conn.text}
          </p>
          </div>
        </Link>
        <IconButton label="Đăng xuất" onClick={onLogout}>
          <LogOut />
        </IconButton>
      </footer>
    </aside>
  )
}
