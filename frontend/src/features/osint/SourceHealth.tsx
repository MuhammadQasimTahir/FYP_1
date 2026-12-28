import { GlassCard } from '@/components/glass/GlassCard'
import type { OsintSource } from '@/lib/api'
import { formatNumber, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

import { STATE_META } from './labels'

/** The collection health panel: how the last run of each source went. */
export function SourceHealth({ sources }: { sources: OsintSource[] }) {
  return (
    <ul aria-label="Collection health" className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {sources.map((source) => (
        <li key={source.source_id}>
          <GlassCard padding="sm" className="h-full">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-fg">{source.name}</h2>
              <p className="flex items-center gap-2 text-sm text-fg-secondary">
                <span
                  aria-hidden
                  className={cn(
                    'size-2.5 rounded-full',
                    source.running
                      ? 'bg-brand-300 motion-safe:animate-pulse-soft'
                      : STATE_META[source.state].dot,
                  )}
                />
                {source.running ? 'Collecting' : STATE_META[source.state].label}
              </p>
            </div>
            <p className="mt-3 text-sm text-fg-secondary">{lastRun(source)}</p>
            <p className="mt-1 text-xs text-fg-muted">
              {formatNumber(source.item_count)} stored{nextRun(source)}
            </p>
          </GlassCard>
        </li>
      ))}
    </ul>
  )
}

function lastRun({ state, last_run: run, key_name }: OsintSource): string {
  if (state === 'no_key') return `Add ${key_name ?? 'its key'} to the backend .env, then restart the API.`
  if (!run) return 'It has not been asked yet.'
  const when = formatRelative(run.started_at)
  if (run.detail) return `Last try ${when}: ${run.detail}. It is asked again in the next cycle.`
  const unreadable = run.unreadable > 0 ? `, ${formatNumber(run.unreadable)} unreadable` : ''
  return `Last run ${when}: ${formatNumber(run.added)} new, ${formatNumber(run.duplicates)} duplicates removed${unreadable}.`
}

function nextRun({ next_run_at: next }: OsintSource): string {
  if (!next) return ''
  return Date.parse(next) <= Date.now() ? ' · next run in a moment' : ` · next run ${formatRelative(next)}`
}
