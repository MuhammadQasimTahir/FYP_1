import { ExternalLink, Rss } from 'lucide-react'

import { GlassCard } from '@/components/glass/GlassCard'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import type { OsintReport } from '@/lib/api'
import { formatDateTime } from '@/lib/format'

/** Who reported this indicator in our own OSINT feed, and as what. */
export function OsintReports({ reports }: { reports: OsintReport[] }) {
  return (
    <GlassCard>
      <h2
        id="osint-heading"
        className="flex items-center gap-2 text-sm font-semibold tracking-wide text-fg-secondary"
      >
        <Rss className="size-4 text-brand-300" aria-hidden />
        Reported in our OSINT feed
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        A reported indicator is at least suspicious, even when the services below find nothing.
      </p>
      <ul className="mt-4 space-y-3">
        {reports.map((r) => (
          <li
            key={`${r.source}-${r.what}`}
            className="glass-flat flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"
          >
            <div className="min-w-52 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm text-fg">
                <Badge size="sm" variant="outline">
                  {r.source}
                </Badge>
                <span className="min-w-0 break-words">{r.what}</span>
              </p>
              <p className="mt-1.5 text-xs text-fg-muted">
                {r.count > 1 ? `${r.count} reports, the newest on ` : 'Reported on '}
                <time dateTime={r.reported_at}>{formatDateTime(r.reported_at)}</time>
              </p>
            </div>
            <a
              href={r.url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ExternalLink />
              Report on {r.source}
            </a>
          </li>
        ))}
      </ul>
    </GlassCard>
  )
}
