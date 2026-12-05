import { Users } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useAvatarUrl } from '@/lib/avatars'
import { avatarHue, initials } from '@/lib/format'
import { useUsers } from '@/lib/users-context'
import { cn } from '@/lib/utils'

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-12 text-base',
  xl: 'size-20 text-2xl',
}

const DOT = {
  sm: 'size-2.5',
  md: 'size-3',
  lg: 'size-3.5',
  xl: 'size-4',
}

export default function UserAvatar({ name, userId, avatarVersion, group = false, size = 'md', showPresence = false, className }) {
  const users = useUsers()
  const known = userId ? users?.byId.get(userId) : null
  const version = avatarVersion !== undefined ? avatarVersion : known?.avatarVersion
  const url = useAvatarUrl(group ? null : userId, version)
  const online = showPresence && userId && users?.isOnline(userId)

  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <Avatar className={cn(SIZES[size], 'after:hidden')} style={{ '--hue': avatarHue(name) }}>
        {url && <AvatarImage src={url} alt="" className="object-cover" />}
        <AvatarFallback
          className={cn(
            'font-semibold',
            'bg-[oklch(0.9_0.06_var(--hue))] text-[oklch(0.38_0.1_var(--hue))]',
            'dark:bg-[oklch(0.38_0.07_var(--hue))] dark:text-[oklch(0.92_0.05_var(--hue))]',
          )}
        >
          {group ? <Users className="size-[55%]" aria-hidden="true" /> : initials(name)}
        </AvatarFallback>
      </Avatar>
      {online && (
        <span
          className={cn('absolute right-0 bottom-0 rounded-full bg-emerald-500 ring-2 ring-card', DOT[size])}
          aria-label="Đang hoạt động"
          role="img"
        />
      )}
    </span>
  )
}
