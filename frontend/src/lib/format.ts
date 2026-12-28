const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' })
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

/** Local date and time, for example "29 Nov 2026, 15:50:07". */
export function formatDateTime(iso: string | number | Date): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? String(iso) : dateTime.format(date)
}

/** "just now", "3 minutes ago", "yesterday". */
export function formatRelative(iso: string | number | Date, now: number = Date.now()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  const seconds = Math.round((date.getTime() - now) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 45) return 'just now'
  if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute')
  if (abs < 86_400) return relative.format(Math.round(seconds / 3600), 'hour')
  return relative.format(Math.round(seconds / 86_400), 'day')
}

/** "640 ms" under a second, "3.2 s" above. */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`
}

export function formatNumber(n: number): string {
  return n.toLocaleString()
}

const ACRONYMS: Record<string, string> = {
  asn: 'ASN',
  isp: 'ISP',
  id: 'ID',
  ip: 'IP',
  url: 'URL',
  dns: 'DNS',
  tld: 'TLD',
  md5: 'MD5',
  sha1: 'SHA-1',
  sha256: 'SHA-256',
}

/** "totalReports" → "Total reports", "as_owner" → "AS owner", "asn" → "ASN". */
export function formatKey(key: string): string {
  const words = key
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w) => ACRONYMS[w] ?? (w === 'as' ? 'AS' : w))
    .join(' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Keys whose numbers are identifiers, not quantities: no thousands separator. */
const IDENTIFIER_KEY = /(^|_|[a-z])(asn|id|ports?|year|code)$/i

/** A primitive provider value as display text. Objects and arrays are rendered elsewhere. */
export function formatScalar(value: unknown, key = ''): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return IDENTIFIER_KEY.test(key) ? String(value) : formatNumber(value)
  if (typeof value === 'string') return ISO_DATE.test(value) ? formatDateTime(value) : value
  return JSON.stringify(value)
}

/**
 * Defang an indicator for display, so it cannot be clicked or auto-linked
 * when copied into chat: http → hxxp, . → [.]
 */
export function defang(text: string): string {
  return text.replace(/^http/i, (m) => (m === 'HTTP' ? 'HXXP' : 'hxxp')).replace(/\./g, '[.]')
}
