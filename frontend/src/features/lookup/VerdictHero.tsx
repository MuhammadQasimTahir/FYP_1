import { Clock, Copy, Database, Hash, Timer } from 'lucide-react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'

import { GlassCard } from '@/components/glass/GlassCard'
import { ScoreGauge } from '@/components/glass/ScoreGauge'
import { VerdictBadge } from '@/components/glass/VerdictBadge'
import { Badge } from '@/components/ui/badge'
import { Tooltip } from '@/components/ui/tooltip'
import type { LookupResponse } from '@/lib/api'
import { copyText } from '@/lib/clipboard'
import { IOC_TYPE_META, VERDICT_META } from '@/lib/domain'
import { formatDateTime, formatDuration } from '@/lib/format'

import { servedFromCache } from './result-utils'

interface VerdictHeroProps {
  result: LookupResponse
  /** Client-measured response time, when this browser made the lookup. */
  durationMs?: number
  actions?: ReactNode
}

export function VerdictHero({ result, durationMs, actions }: VerdictHeroProps) {
  const type = IOC_TYPE_META[result.ioc_type]
  const TypeIcon = type.icon
  const cached = servedFromCache(result)

  return (
    <GlassCard glow padding="none">
      <div className="relative flex flex-col gap-6 p-6 sm:p-8 md:flex-row md:items-center md:gap-10">
        <ScoreGauge score={result.score} verdict={result.verdict} className="self-center" />
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <VerdictBadge verdict={result.verdict} size="lg" />
            <p className="text-sm text-fg-secondary">{VERDICT_META[result.verdict].description}</p>
          </div>

          <div className="glass-flat flex items-center gap-3 rounded-xl px-3 py-2.5">
            <Badge variant="brand" className="shrink-0">
              <TypeIcon aria-hidden />
              {type.label}
            </Badge>
            <p
              className="min-w-0 flex-1 font-mono text-base break-all text-fg sm:text-lg"
              aria-label="Indicator"
            >
              {result.ioc}
            </p>
            <Tooltip content="Copy indicator">
              <button
                type="button"
                aria-label="Copy indicator"
                className="shrink-0 rounded-lg p-2 text-fg-secondary transition-colors hover:bg-glass hover:text-fg"
                onClick={() => {
                  copyText(result.ioc).then(
                    () => toast.success('Copied indicator'),
                    () => toast.error('Could not copy'),
                  )
                }}
              >
                <Copy className="size-4" />
              </button>
            </Tooltip>
          </div>

          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-fg-secondary">
            <li className="flex items-center gap-1.5">
              <Hash className="size-4 text-brand-300" aria-hidden />
              Lookup {result.id}
            </li>
            <li className="flex items-center gap-1.5">
              <Clock className="size-4 text-brand-300" aria-hidden />
              <time dateTime={result.created_at}>{formatDateTime(result.created_at)}</time>
            </li>
            {durationMs !== undefined ? (
              <li className="flex items-center gap-1.5">
                <Timer className="size-4 text-brand-300" aria-hidden />
                Answered in <span className="font-mono text-fg">{formatDuration(durationMs)}</span>
              </li>
            ) : null}
            {cached ? (
              <li className="flex items-center gap-1.5">
                <Database className="size-4 text-brand-300" aria-hidden />
                Served from cache
              </li>
            ) : null}
          </ul>

          {actions ? <div className="border-t border-glass-border pt-4">{actions}</div> : null}
        </div>
      </div>
    </GlassCard>
  )
}
