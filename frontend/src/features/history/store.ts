import * as z from 'zod/mini'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import { IOC_TYPES, type LookupResponse, PROVIDER_STATUSES, VERDICTS } from '@/lib/api'

/**
 * Lookups made in this browser. The backend has no list endpoint yet, so this is the
 * only history there is, and the UI labels it "Local history". Full results are
 * fetched again by id when an entry is opened.
 */

export const HISTORY_LIMIT = 200
export const HISTORY_STORAGE_KEY = 'threatlens.history.v1'

const SESSION_KEY = 'threatlens.sessionStartedAt'

/** When this tab's session began. It survives reloads; a new tab starts a new session. */
function sessionStart(): number {
  const now = Date.now()
  try {
    const saved = Number(sessionStorage.getItem(SESSION_KEY))
    if (saved > 0 && saved <= now) return saved
    sessionStorage.setItem(SESSION_KEY, String(now))
  } catch {
    // Storage can be unavailable (private mode, blocked site data). Fall back to this page load.
  }
  return now
}

/** "Lookups this session" counts lookups saved after this time. */
export const SESSION_STARTED_AT = sessionStart()

const entrySchema = z.object({
  id: z.int().check(z.positive()),
  ioc: z.string(),
  ioc_type: z.enum(IOC_TYPES),
  verdict: z.enum(VERDICTS),
  score: z.nullable(z.number()),
  created_at: z.string(),
  /** Client-measured response time, for the NFR-01 benchmark. */
  durationMs: z.number().check(z.nonnegative()),
  /** Local time the entry was saved. */
  savedAt: z.number(),
  /** Per-provider outcome, for the Providers page. */
  providers: z.array(
    z.object({ provider: z.string(), status: z.enum(PROVIDER_STATUSES), cached: z.boolean() }),
  ),
})

export type HistoryEntry = z.infer<typeof entrySchema>

export function historyEntryFromResult(result: LookupResponse, durationMs: number): HistoryEntry {
  return {
    id: result.id,
    ioc: result.ioc,
    ioc_type: result.ioc_type,
    verdict: result.verdict,
    score: result.score,
    created_at: result.created_at,
    durationMs: Math.max(0, Math.round(durationMs)),
    savedAt: Date.now(),
    providers: result.providers.map(({ provider, status, cached }) => ({ provider, status, cached })),
  }
}

/** localStorage is user-editable, so anything that does not parse is dropped. */
function sanitize(value: unknown): HistoryEntry[] {
  const raw = (value as { entries?: unknown } | null)?.entries
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item) => {
    const parsed = entrySchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}

interface HistoryState {
  entries: HistoryEntry[]
  add: (entry: HistoryEntry) => void
  remove: (id: number) => void
  clear: () => void
}

export const useHistoryStore = create<HistoryState>()(
  persist(
    (set) => ({
      entries: [],
      add: (entry) =>
        set((s) => ({
          entries: [entry, ...s.entries.filter((e) => e.id !== entry.id)].slice(0, HISTORY_LIMIT),
        })),
      remove: (id) => set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),
      clear: () => set({ entries: [] }),
    }),
    {
      name: HISTORY_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ entries: s.entries }),
      // Version 1 is the first shape. Future versions convert old entries here.
      migrate: (persisted) => ({ entries: sanitize(persisted) }),
      merge: (persisted, current) => ({ ...current, entries: sanitize(persisted) }),
    },
  ),
)
