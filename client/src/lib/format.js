const AVATAR_HUES = [168, 24, 262, 340, 205, 45, 120, 292]

export function avatarHue(seed = '') {
  let h = 0
  for (const ch of String(seed)) h = (h * 31 + ch.codePointAt(0)) >>> 0
  return AVATAR_HUES[h % AVATAR_HUES.length]
}

export function initials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

export function toDate(value) {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

export function formatTime(value) {
  const d = toDate(value)
  return d ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''
}

export function formatListTime(value) {
  const d = toDate(value)
  if (!d) return ''
  const now = new Date()
  if (sameDay(d, now)) return formatTime(d)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(d, yesterday)) return 'Hôm qua'
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

export function formatDayLabel(value) {
  const d = toDate(value)
  if (!d) return ''
  const now = new Date()
  if (sameDay(d, now)) return 'Hôm nay'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(d, yesterday)) return 'Hôm qua'
  return d.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' })
}

export function dayKey(value) {
  const d = toDate(value)
  return d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : ''
}

export function messageSummary(message) {
  if (!message) return ''
  if (message.fileName) return message.content ? `Tệp ${message.fileName}: ${message.content}` : `Tệp ${message.fileName}`
  return message.content
}
