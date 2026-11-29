import type { LookupResponse } from '@/lib/api'
import { STATUS_META } from '@/lib/domain'

/** Split "virustotal: 12 of 94 engines…" into the provider and the sentence. */
export function parseReason(reason: string): { provider: string | null; text: string } {
  const match = /^([a-z0-9_-]+):\s+(.*)$/i.exec(reason)
  return match?.[1] && match[2] !== undefined
    ? { provider: match[1], text: match[2] }
    : { provider: null, text: reason }
}

/** A curl command that repeats this lookup. The IOC is shell-quoted, never interpolated raw. */
export function toCurl(ioc: string, origin: string): string {
  const body = JSON.stringify({ ioc }).replace(/'/g, `'\\''`)
  return [
    `curl -X POST '${origin}/api/v1/lookup' \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -d '${body}'`,
  ].join('\n')
}

/** True when every source that answered was served from the Redis cache. */
export function servedFromCache(result: LookupResponse): boolean {
  const answered = result.providers.filter((p) => STATUS_META[p.status].answered)
  return answered.length > 0 && answered.every((p) => p.cached)
}
