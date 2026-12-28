import type { IocType } from '@/lib/api'

/**
 * Client-side guess at what kind of indicator someone is typing. It mirrors the
 * backend's rules (backend/app/ioc.py) closely enough to be a useful hint, but the
 * backend's answer is always the source of truth.
 */

export interface IocHint {
  /** The guessed type, or null when it does not look like any indicator yet. */
  type: IocType | null
  /** The input after undoing defanging. */
  refanged: string
  /** True when the input contained defanging such as hxxp:// or [.]. */
  wasDefanged: boolean
  /** A private or reserved IP, which the backend will reject. */
  privateIp: boolean
}

const URL_RE = /^(?:https?|ftp):\/\/[^\s/$.?#][^\s]*$/i
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/
const HEX_RE = /^[0-9a-f]+$/i
const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/
const EMAIL_NAME_RE = /^(?!\.)(?!.*\.\.)[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}(?<!\.)$/i
const HASH_BY_LENGTH: Record<number, IocType> = { 32: 'md5', 40: 'sha1', 64: 'sha256' }

/** Undo common defanging: hxxp, [.], (.), {.}, [dot], [:], [://], [@], [at]. */
export function refang(text: string): string {
  const plain = text
    .trim()
    .replace(/^hxxp/i, 'http')
    .replace(/\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\)/gi, '.')
    .replace('[://]', '://')
    .replace('[:]', ':')
  return plain.includes('://') ? plain : plain.replace(/\[@\]|\(@\)|\[at\]|\(at\)/gi, '@')
}

function isPrivateIpv4(ip: string): boolean {
  const [a = 0, b = 0] = ip.split('.').map(Number)
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  )
}

function isIpv6(text: string): boolean {
  if (!text.includes(':') || !/^[0-9a-f:.]+$/i.test(text)) return false
  try {
    new URL(`http://[${text}]/`)
    return true
  } catch {
    return false
  }
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase()
  return lower === '::1' || lower === '::' || /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower)
}

export function guessIocType(input: string): IocHint {
  const refanged = refang(input)
  const wasDefanged = refanged !== input.trim()
  const hint = (type: IocType | null, privateIp = false): IocHint => ({
    type,
    refanged,
    wasDefanged,
    privateIp,
  })

  if (!refanged) return hint(null)
  if (URL_RE.test(refanged)) return hint('url')
  if (IPV4_RE.test(refanged)) return hint('ipv4', isPrivateIpv4(refanged))
  if (isIpv6(refanged)) return hint('ipv6', isPrivateIpv6(refanged))
  const hashType = HASH_BY_LENGTH[refanged.length]
  if (hashType && HEX_RE.test(refanged)) return hint(hashType)
  const at = refanged.lastIndexOf('@')
  const host = refanged.slice(at + 1).toLowerCase()
  if (DOMAIN_RE.test(host.replace(/\.$/, ''))) {
    if (at < 0) return hint('domain')
    if (EMAIL_NAME_RE.test(refanged.slice(0, at))) return hint('email')
  }
  return hint(null)
}
