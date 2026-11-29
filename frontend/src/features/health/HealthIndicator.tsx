import { StatusDot } from '@/components/glass/StatusDot'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import { type ApiStatus, useApiStatus } from './hooks'

function describe(status: ApiStatus): string {
  const when = status.checkedAt ? ` Last checked ${status.checkedAt.toLocaleTimeString()}.` : ''
  if (status.tone === 'online') return `The ThreatLens API is answering.${when}`
  if (status.tone === 'offline') return `Cannot reach the ThreatLens API. Is the backend running?${when}`
  return 'Checking the ThreatLens API…'
}

/** Compact pill for the top bar. Polls GET /health every 15 s. */
export function HealthIndicator() {
  const status = useApiStatus()
  return (
    <Tooltip content={describe(status)} side="bottom">
      <div
        role="status"
        tabIndex={0}
        className="flex h-9 items-center gap-2 rounded-full border border-glass-border bg-glass px-3 text-xs font-medium text-fg-secondary"
      >
        <StatusDot tone={status.tone} />
        <span className="hidden sm:inline">{status.label}</span>
        <span className="sr-only sm:hidden">{status.label}</span>
      </div>
    </Tooltip>
  )
}

/** Card for the bottom of the sidebar. Collapses to just the dot. */
export function ApiStatusCard({ collapsed }: { collapsed: boolean }) {
  const status = useApiStatus()
  if (collapsed) {
    return (
      <Tooltip content={describe(status)} side="right">
        <div
          role="status"
          tabIndex={0}
          className="grid h-10 place-items-center rounded-xl"
          aria-label={status.label}
        >
          <StatusDot tone={status.tone} />
        </div>
      </Tooltip>
    )
  }
  return (
    <div role="status" className="glass-flat rounded-xl px-3 py-2.5">
      <div className="flex items-center gap-2">
        <StatusDot tone={status.tone} />
        <span
          className={cn('text-sm font-medium', status.tone === 'online' ? 'text-fg' : 'text-fg-secondary')}
        >
          {status.label}
        </span>
      </div>
      <p className="mt-1 text-xs text-fg-muted">
        {status.checkedAt ? `Checked ${status.checkedAt.toLocaleTimeString()}` : 'First check running'} ·
        every 15 s
      </p>
    </div>
  )
}
