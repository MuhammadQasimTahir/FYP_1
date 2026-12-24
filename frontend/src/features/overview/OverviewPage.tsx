import { ArrowRight, HardDrive } from 'lucide-react'
import { useInView } from 'motion/react'
import { lazy, Suspense, useMemo, useRef } from 'react'
import { Link, useNavigate } from 'react-router'

import { GlassCard } from '@/components/glass/GlassCard'
import { GradientText } from '@/components/glass/GradientText'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { historyStats } from '@/features/history/stats'
import { useHistoryStore } from '@/features/history/store'
import { LookupForm } from '@/features/lookup/LookupForm'
import type { LookupNavigationState } from '@/features/lookup/LookupPage'

import { RecentLookups } from './RecentLookups'
import { StatTiles } from './StatTiles'

const VerdictDonut = lazy(() => import('./VerdictDonut'))

function LocalHistoryBadge() {
  return (
    <Badge variant="outline" title="Stored in this browser. The backend has no list endpoint yet.">
      <HardDrive aria-hidden />
      Local history
    </Badge>
  )
}

/** Recharts is large, so the chart's code loads only once its card is near the screen. */
function DeferredDonut({ byVerdict }: { byVerdict: Parameters<typeof VerdictDonut>[0]['byVerdict'] }) {
  const ref = useRef<HTMLDivElement>(null)
  const visible = useInView(ref, { once: true, margin: '200px' })
  const placeholder = <Skeleton className="mx-auto size-[200px] rounded-full" />
  return (
    <div ref={ref} className="min-h-[200px]">
      {visible ? (
        <Suspense fallback={placeholder}>
          <VerdictDonut byVerdict={byVerdict} />
        </Suspense>
      ) : (
        placeholder
      )}
    </div>
  )
}

export default function OverviewPage() {
  const entries = useHistoryStore((s) => s.entries)
  const stats = useMemo(() => historyStats(entries), [entries])
  const navigate = useNavigate()

  return (
    <div className="space-y-6">
      <GlassCard glow padding="lg" className="overflow-hidden">
        <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
          <div>
            <Badge variant="brand">AI-powered threat intelligence</Badge>
            <GradientText
              as="h1"
              className="mt-4 block text-3xl leading-tight font-semibold tracking-tight sm:text-4xl"
            >
              From a suspicious indicator to a verdict in seconds.
            </GradientText>
            <p className="mt-3 max-w-xl text-fg-secondary">
              ThreatLens asks VirusTotal, AbuseIPDB and AlienVault OTX at once and turns their answers into
              one explainable verdict.
            </p>
          </div>
          <div>
            <LookupForm
              variant="compact"
              onSubmit={(ioc) => {
                const state: LookupNavigationState = { ioc }
                void navigate('/lookup', { state })
              }}
            />
          </div>
        </div>
      </GlassCard>

      <section aria-labelledby="stats-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="stats-heading" className="text-sm font-semibold tracking-wide text-fg-secondary">
            At a glance
          </h2>
          <LocalHistoryBadge />
        </div>
        <StatTiles stats={stats} />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <GlassCard>
          <h2 className="mb-5 text-sm font-semibold tracking-wide text-fg-secondary">Verdict distribution</h2>
          <DeferredDonut byVerdict={stats.byVerdict} />
        </GlassCard>
        <GlassCard>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-wide text-fg-secondary">Recent lookups</h2>
            {entries.length > 0 ? (
              <Link to="/history" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                View all
                <ArrowRight />
              </Link>
            ) : null}
          </div>
          <RecentLookups entries={entries.slice(0, 6)} />
        </GlassCard>
      </div>
    </div>
  )
}
