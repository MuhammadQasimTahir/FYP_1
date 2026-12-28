import { Gauge, ShieldCheck } from 'lucide-react'
import * as m from 'motion/react-m'

import { GlassCard } from '@/components/glass/GlassCard'
import { ProviderAvatar } from '@/components/ProviderAvatar'
import { Badge } from '@/components/ui/badge'
import type { ProviderObservation } from '@/features/history/stats'
import type { ProviderStatus } from '@/lib/api'
import { providerMeta, STATUS_META } from '@/lib/domain'
import { formatRelative } from '@/lib/format'

const SUMMARY: Record<ProviderStatus, string> = {
  ok: 'Working. Answered the last lookup that used it.',
  not_found: 'Working. Had no record of the last indicator.',
  skipped: 'No API key configured on the server.',
  unsupported: 'Not used for the last indicator type.',
  rate_limited: 'Out of free requests for now. It is asked again on the next lookup.',
  error: 'The last call failed. It is retried on the next lookup.',
}

const COUNT_ORDER: ProviderStatus[] = ['ok', 'not_found', 'skipped', 'unsupported', 'rate_limited', 'error']

export function ProviderStatusGrid({ observations }: { observations: ProviderObservation[] }) {
  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {observations.map((o, i) => {
        const meta = providerMeta(o.provider)
        const last = o.last
        const LastIcon = last ? STATUS_META[last.status].icon : Gauge
        return (
          <m.li
            key={o.provider}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <GlassCard interactive className="h-full">
              <div className="flex items-start gap-3">
                <ProviderAvatar provider={o.provider} />
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-fg">{meta.name}</h2>
                  <p className="text-xs text-fg-muted">{meta.covers}</p>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-fg-muted">Free tier</dt>
                <dd className="text-fg-secondary">{meta.freeTier}</dd>
                <dt className="text-fg-muted">Server key</dt>
                <dd
                  className={
                    meta.envVar ? 'font-mono text-xs leading-5 text-fg-secondary' : 'text-fg-secondary'
                  }
                >
                  {meta.envVar ?? 'Not needed'}
                </dd>
              </dl>

              <div className="glass-flat mt-4 rounded-xl p-3">
                <p className="flex items-center gap-2 text-sm font-medium text-fg">
                  <LastIcon className="size-4 text-brand-300" aria-hidden />
                  {last ? STATUS_META[last.status].label : 'Not seen yet'}
                  {last ? (
                    <span className="ml-auto text-xs font-normal text-fg-muted">
                      {formatRelative(last.at)}
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-xs text-fg-secondary">
                  {last ? SUMMARY[last.status] : 'Run a lookup to see how this source answers.'}
                </p>
              </div>

              {o.sampled > 0 ? (
                <div className="mt-4">
                  <p className="text-xs text-fg-muted">
                    Last {o.sampled} {o.sampled === 1 ? 'lookup' : 'lookups'} in this browser
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {COUNT_ORDER.filter((s) => o.counts[s] > 0).map((s) => {
                      const Icon = STATUS_META[s].icon
                      return (
                        <li key={s}>
                          <Badge size="sm" variant="outline">
                            <Icon aria-hidden />
                            {STATUS_META[s].label} <span className="font-mono text-fg">{o.counts[s]}</span>
                          </Badge>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null}

              {meta.ipOnly ? (
                <p className="mt-4 flex items-center gap-1.5 text-xs text-fg-muted">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  Domains, URLs and hashes show as “Not applicable”. That is expected.
                </p>
              ) : null}
            </GlassCard>
          </m.li>
        )
      })}
    </ul>
  )
}
