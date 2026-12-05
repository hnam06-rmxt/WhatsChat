import { Check, X } from 'lucide-react'
import { checkPassword } from '@/lib/password'
import { cn } from '@/lib/utils'

export default function PasswordChecklist({ password, id }) {
  const rules = checkPassword(password)
  return (
    <ul id={id} className="grid gap-1 text-xs sm:grid-cols-2" aria-label="Yêu cầu mật khẩu">
      {rules.map((rule) => (
        <li
          key={rule.key}
          className={cn('flex items-center gap-1.5', rule.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground')}
        >
          {rule.ok ? <Check className="size-3.5 shrink-0" aria-hidden="true" /> : <X className="size-3.5 shrink-0" aria-hidden="true" />}
          <span>
            {rule.label}
            <span className="sr-only">{rule.ok ? ': đạt' : ': chưa đạt'}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
