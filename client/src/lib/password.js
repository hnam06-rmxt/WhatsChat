const encoder = new TextEncoder()

export const PASSWORD_RULES = [
  { key: 'length', label: 'Ít nhất 8 ký tự', test: (p) => [...p].length >= 8 },
  { key: 'upper', label: 'Có chữ in hoa', test: (p) => /\p{Lu}/u.test(p) },
  { key: 'lower', label: 'Có chữ in thường', test: (p) => /\p{Ll}/u.test(p) },
  { key: 'digit', label: 'Có chữ số', test: (p) => /\p{Nd}/u.test(p) },
  { key: 'special', label: 'Có ký tự đặc biệt, ví dụ ! @ # ?', test: (p) => /[\p{P}\p{S}]/u.test(p) },
  { key: 'bytes', label: 'Không quá 72 byte', test: (p) => encoder.encode(p).length <= 72 },
]

export function checkPassword(password) {
  return PASSWORD_RULES.map((rule) => ({ ...rule, ok: rule.test(password) }))
}

export function isStrongPassword(password) {
  return PASSWORD_RULES.every((rule) => rule.test(password))
}
