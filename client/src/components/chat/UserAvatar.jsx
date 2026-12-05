import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { api } from '@/lib/api'
import { avatarHue, initials } from '@/lib/format'
import { cn } from '@/lib/utils'

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-12 text-base',
}

export default function UserAvatar({ name, userId, version, online, group = false, size = 'md', className }) {
  const [image, setImage] = useState(null)
  useEffect(() => {
    if (group || !userId || version === null) return
    const controller = new AbortController()
    let url
    api.avatar(userId, version, controller.signal).then((data) => {
      if (controller.signal.aborted) return
      url = URL.createObjectURL(data)
      setImage({ userId, version, url })
    }).catch(() => {})
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [group, userId, version])
  const url = !group && image?.userId === userId && image?.version === version ? image?.url : null
  return (
    <Avatar className={cn(SIZES[size], 'after:hidden', className)} style={{ '--hue': avatarHue(name) }}>
      {url && <AvatarImage src={url} alt="" />}
      <AvatarFallback
        className={cn(
          'font-semibold',
          'bg-[oklch(0.9_0.06_var(--hue))] text-[oklch(0.38_0.1_var(--hue))]',
          'dark:bg-[oklch(0.38_0.07_var(--hue))] dark:text-[oklch(0.92_0.05_var(--hue))]',
        )}
      >
        {group ? <Users className="size-[55%]" aria-hidden="true" /> : initials(name)}
      </AvatarFallback>
      {online && <span title="Đang hoạt động" role="img" aria-label="Đang hoạt động"
        className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />}
    </Avatar>
  )
}
