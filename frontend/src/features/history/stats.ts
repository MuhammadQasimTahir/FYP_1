import type { ProviderStatus, Verdict } from '@/lib/api'
import { KNOWN_PROVIDERS } from '@/lib/domain'

import { type HistoryEntry, SESSION_STARTED_AT } from './store'

export interface HistoryStats {
  total: number
  thisSession: number
  byVerdict: Record<Verdict, number>
  /** Mean client-measured response time, or null with no history. */
  averageMs: number | null
}

export function historyStats(entries: HistoryEntry[]): HistoryStats {
  const byVerdict: Record<Verdict, number> = { malicious: 0, suspicious: 0, clean: 0, unknown: 0 }
  let totalMs = 0
  let thisSession = 0
  for (const e of entries) {
    byVerdict[e.verdict] += 1
    totalMs += e.durationMs
    if (e.savedAt >= SESSION_STARTED_AT) thisSession += 1
  }
  return {
    total: entries.length,
    thisSession,
    byVerdict,
    averageMs: entries.length > 0 ? totalMs / entries.length : null,
  }
}

export interface ProviderObservation {
  provider: string
  /** The status in the most recent lookup that included this provider. */
  last: { status: ProviderStatus; at: number } | null
  counts: Record<ProviderStatus, number>
  sampled: number
}

/** How each provider has behaved over the most recent lookups in this browser. */
export function providerObservations(entries: HistoryEntry[], window = 50): ProviderObservation[] {
  const recent = entries.slice(0, window)
  const seen = new Set<string>(KNOWN_PROVIDERS)
  for (const e of recent) for (const p of e.providers) seen.add(p.provider)

  return [...seen].map((provider) => {
    const counts: Record<ProviderStatus, number> = {
      ok: 0,
      not_found: 0,
      skipped: 0,
      unsupported: 0,
      rate_limited: 0,
      error: 0,
    }
    let last: ProviderObservation['last'] = null
    let sampled = 0
    for (const e of recent) {
      const p = e.providers.find((x) => x.provider === provider)
      if (!p) continue
      counts[p.status] += 1
      sampled += 1
      last ??= { status: p.status, at: e.savedAt }
    }
    return { provider, last, counts, sampled }
  })
}
