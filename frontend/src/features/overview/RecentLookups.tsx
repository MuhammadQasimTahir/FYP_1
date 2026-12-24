import { ArrowRight, ChevronRight, ScanSearch } from 'lucide-react'
import * as m from 'motion/react-m'
import { Link, useNavigate } from 'react-router'

import { DefangedIoc } from '@/components/DefangedIoc'
import { VerdictBadge } from '@/components/glass/VerdictBadge'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import type { HistoryEntry } from '@/features/history/store'
import { IOC_TYPE_META } from '@/lib/domain'
import { formatDateTime, formatRelative } from '@/lib/format'

export function RecentLookups({ entries }: { entries: HistoryEntry[] }) {
  const navigate = useNavigate()

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <ScanSearch className="size-6 text-brand-300" aria-hidden />
        <p className="text-sm text-fg-secondary">No lookups in this browser yet.</p>
        <Link to="/lookup" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
          Analyze an IOC
          <ArrowRight />
        </Link>
      </div>
    )
  }

  return (
    <ul className="-mx-2 divide-y divide-glass-border">
      {entries.map((e, i) => (
        <m.li
          key={e.id}
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: i * 0.05 }}
          onClick={() => void navigate(`/lookups/${e.id}`)}
          className="group flex cursor-pointer items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-glass"
        >
          <VerdictBadge verdict={e.verdict} size="sm" className="w-28 shrink-0 justify-center" />
          <div className="min-w-0 flex-1">
            <DefangedIoc ioc={e.ioc} type={e.ioc_type} className="text-sm" />
            <p className="mt-0.5 flex items-center gap-2 text-xs text-fg-muted">
              <Badge size="sm" variant="outline">
                {IOC_TYPE_META[e.ioc_type].label}
              </Badge>
              <time dateTime={e.created_at} title={formatDateTime(e.created_at)}>
                {formatRelative(e.created_at)}
              </time>
            </p>
          </div>
          <span className="hidden font-mono text-sm text-fg-secondary sm:block">{e.score ?? '—'}</span>
          <Link
            to={`/lookups/${e.id}`}
            onClick={(ev) => ev.stopPropagation()}
            aria-label={`Open lookup ${e.id} for ${e.ioc}`}
            className="rounded-lg p-1.5 text-fg-muted transition-colors group-hover:text-fg"
          >
            <ChevronRight className="size-4" />
          </Link>
        </m.li>
      ))}
    </ul>
  )
}
