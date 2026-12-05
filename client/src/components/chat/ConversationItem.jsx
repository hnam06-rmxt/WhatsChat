import { Badge } from '@/components/ui/badge'
import { Pin } from 'lucide-react'
import { formatListTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import UserAvatar from './UserAvatar'

function preview(conversation, meId) {
  const last = conversation.lastMessage
  if (!last) return conversation.type === 'GROUP' ? 'Nhóm mới, chưa có tin nhắn' : 'Chưa có tin nhắn'
  const content = last.recalledAt ? 'Tin nhắn đã được thu hồi' : last.content || last.fileName
  if (last.senderId === meId) return `Bạn: ${content}`
  if (conversation.type === 'GROUP') return `${last.senderName}: ${content}`
  return content
}

export default function ConversationItem({ conversation, meId, active, onSelect, online, menu }) {
  const unread = conversation.unread > 0
  return (
    <div className={cn('flex items-center gap-1 rounded-xl pr-2', active ? 'bg-accent text-accent-foreground' : 'hover:bg-muted')}>
    <button
      type="button"
      onClick={() => onSelect(conversation.id)}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex min-w-0 flex-1 items-center gap-3 rounded-xl py-2.5 pl-3 text-left transition-colors',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
      )}
    >
      <UserAvatar name={conversation.name} userId={conversation.peerId} online={online}
        group={conversation.type === 'GROUP'} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1">
            {conversation.pinnedAt && <Pin aria-label="Đã ghim" className="size-3 shrink-0" />}
            <span className={cn('truncate', unread ? 'font-semibold' : 'font-medium')}>{conversation.name}</span>
          </span>
          <span className={cn('shrink-0 text-xs', unread ? 'font-medium text-primary' : 'text-muted-foreground')}>
            {formatListTime(conversation.lastMessage?.createdAt)}
          </span>
        </span>
        <span className="flex items-center justify-between gap-2">
          <span className={cn('truncate text-sm', unread ? 'text-foreground' : 'text-muted-foreground')}>
            {preview(conversation, meId)}
          </span>
          {unread && (
            <Badge className="h-5 min-w-5 shrink-0 rounded-full px-1.5 tabular-nums">
              {conversation.unread > 99 ? '99+' : conversation.unread}
            </Badge>
          )}
        </span>
      </span>
    </button>
    {menu}
    </div>
  )
}
