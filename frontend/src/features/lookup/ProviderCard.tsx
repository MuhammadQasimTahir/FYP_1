import { ChevronDown, Database } from 'lucide-react'
import * as m from 'motion/react-m'
import { Collapsible } from 'radix-ui'
import { useId } from 'react'

import { GlassCard } from '@/components/glass/GlassCard'
import { VerdictBadge } from '@/components/glass/VerdictBadge'
import { ProviderAvatar } from '@/components/ProviderAvatar'
import { Badge } from '@/components/ui/badge'
import type { ProviderResult } from '@/lib/api'
import { describeProviderResult, providerMeta, STATUS_META, VERDICT_META } from '@/lib/domain'
import { cn } from '@/lib/utils'

import { DataView } from './DataView'

/** One source's answer: status, score, reason and its raw details. */
export function ProviderCard({ result }: { result: ProviderResult }) {
  const meta = providerMeta(result.provider)
  const status = STATUS_META[result.status]
  const StatusIcon = status.icon
  const { headline, detail } = describeProviderResult(result)
  const fieldCount = Object.keys(result.data).length
  const scoreId = useId()
  const quiet = !status.answered

  return (
    <GlassCard interactive padding="none" className="flex flex-col" aria-label={`${meta.name} result`}>
      <div className="flex items-start gap-3 p-5 pb-4">
        <ProviderAvatar provider={result.provider} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-fg">{meta.name}</h3>
          <p className="truncate text-xs text-fg-muted">{meta.covers}</p>
        </div>
        <Badge variant={quiet ? 'outline' : 'neutral'} className="shrink-0">
          <StatusIcon aria-hidden />
          {status.label}
        </Badge>
      </div>

      <div className="space-y-3 px-5 pb-5">
        {result.score !== null ? (
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <VerdictBadge verdict={result.label} size="sm" />
              <span id={scoreId} className="font-mono text-sm text-fg-secondary tabular-nums">
                <span className="text-fg">{result.score}</span> / 100
              </span>
            </div>
            <div
              className="h-2 overflow-hidden rounded-full bg-glass-strong"
              role="meter"
              aria-labelledby={scoreId}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={result.score}
            >
              <m.div
                className={cn('h-full rounded-full', VERDICT_META[result.label].fill)}
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(2, result.score)}%` }}
                transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
              />
            </div>
          </div>
        ) : status.answered ? (
          <p className="text-xs text-fg-muted">No score from this source.</p>
        ) : null}

        <p className={cn('text-sm', quiet ? 'text-fg-secondary' : 'text-fg')}>{headline}</p>
        {detail && detail !== headline ? (
          <p className="font-mono text-xs break-words text-fg-muted">{detail}</p>
        ) : null}
        {meta.credit && status.answered ? (
          <a
            href={meta.credit.url}
            target="_blank"
            rel="noreferrer"
            className="block text-xs text-fg-muted underline underline-offset-2 hover:text-fg"
          >
            {meta.credit.text}
          </a>
        ) : null}
        {result.cached ? (
          <Badge size="sm" variant="outline">
            <Database aria-hidden />
            Served from cache
          </Badge>
        ) : null}
      </div>

      {fieldCount > 0 ? (
        <Collapsible.Root className="border-t border-glass-border">
          <Collapsible.Trigger className="group flex w-full items-center justify-between px-5 py-3 text-sm text-fg-secondary transition-colors hover:text-fg">
            <span>
              Details <span className="text-fg-muted">({fieldCount})</span>
            </span>
            <ChevronDown
              className="size-4 transition-transform duration-200 group-data-[state=open]:rotate-180"
              aria-hidden
            />
          </Collapsible.Trigger>
          <Collapsible.Content className="px-5 pb-5">
            <DataView data={result.data} />
          </Collapsible.Content>
        </Collapsible.Root>
      ) : null}
    </GlassCard>
  )
}
