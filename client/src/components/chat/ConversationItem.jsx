import { Badge } from '@/components/ui/badge'
import { formatListTime, messageSummary } from '@/lib/format'
import { cn } from '@/lib/utils'
import UserAvatar from './UserAvatar'

function preview(conversation, meId) {
  const last = conversation.lastMessage
  if (!last) return conversation.type === 'GROUP' ? 'Nhóm mới, chưa có tin nhắn' : 'Chưa có tin nhắn'
  const text = messageSummary(last)
  if (last.senderId === meId) return `Bạn: ${text}`
  if (conversation.type === 'GROUP') return `${last.senderName}: ${text}`
  return text
}

export default function ConversationItem({ conversation, meId, active, onSelect }) {
  const unread = conversation.unread > 0
  return (
    <button
      type="button"
      onClick={() => onSelect(conversation.id)}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        active ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
      )}
    >
      <UserAvatar
        name={conversation.name}
        group={conversation.type === 'GROUP'}
        userId={conversation.peerId}
        showPresence={conversation.type === 'DIRECT'}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn('truncate', unread ? 'font-semibold' : 'font-medium')}>{conversation.name}</span>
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
  )
}
