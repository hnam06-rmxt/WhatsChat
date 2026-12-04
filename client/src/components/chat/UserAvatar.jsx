import { Users } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { avatarHue, initials } from '@/lib/format'
import { cn } from '@/lib/utils'

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-12 text-base',
}

export default function UserAvatar({ name, group = false, size = 'md', className }) {
  return (
    <Avatar className={cn(SIZES[size], 'after:hidden', className)} style={{ '--hue': avatarHue(name) }}>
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
  )
}
