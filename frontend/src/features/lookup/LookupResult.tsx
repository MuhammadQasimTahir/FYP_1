import * as m from 'motion/react-m'

import { GlassCard } from '@/components/glass/GlassCard'
import type { LookupResponse } from '@/lib/api'

import { OsintReports } from './OsintReports'
import { ProviderCard } from './ProviderCard'
import { ReasonsTimeline } from './ReasonsTimeline'
import { ResultActions } from './ResultActions'
import { ResultBanner } from './ResultBanner'
import { VerdictHero } from './VerdictHero'

interface LookupResultProps {
  result: LookupResponse
  durationMs?: number
  onRerun?: (ioc: string) => void
  rerunning?: boolean
  /** Hide the permalink when already on the permalink page. */
  showPermalink?: boolean
}

const container = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } }
const item = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const } },
}

/** The full result of one lookup. Used by the analyzer and the permalink page. */
export function LookupResult({
  result,
  durationMs,
  onRerun,
  rerunning,
  showPermalink = true,
}: LookupResultProps) {
  const rerun = onRerun ? () => onRerun(result.ioc) : undefined

  return (
    <m.div variants={container} initial="hidden" animate="show" className="space-y-6">
      <m.div variants={item}>
        <VerdictHero
          result={result}
          durationMs={durationMs}
          actions={
            <ResultActions
              result={result}
              onRerun={rerun}
              rerunning={rerunning}
              showPermalink={showPermalink}
            />
          }
        />
      </m.div>

      <m.div variants={item}>
        <ResultBanner result={result} onRerun={rerun} />
      </m.div>

      {result.osint.length > 0 ? (
        <m.section variants={item} aria-labelledby="osint-heading">
          <OsintReports reports={result.osint} />
        </m.section>
      ) : null}

      <section aria-labelledby="sources-heading" className="space-y-3">
        <m.h2
          variants={item}
          id="sources-heading"
          className="text-sm font-semibold tracking-wide text-fg-secondary"
        >
          Sources
        </m.h2>
        <ul className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {result.providers.map((p) => (
            <m.li key={p.provider} variants={item}>
              <ProviderCard result={p} />
            </m.li>
          ))}
        </ul>
      </section>

      <m.section variants={item} aria-labelledby="evidence-heading">
        <GlassCard>
          <h2 id="evidence-heading" className="mb-4 text-sm font-semibold tracking-wide text-fg-secondary">
            Evidence
          </h2>
          <ReasonsTimeline reasons={result.reasons} />
        </GlassCard>
      </m.section>
    </m.div>
  )
}
