import * as m from 'motion/react-m'

import { CountUp } from '@/components/glass/CountUp'
import type { Verdict } from '@/lib/api'
import { VERDICT_META } from '@/lib/domain'
import { cn } from '@/lib/utils'

interface ScoreGaugeProps {
  /** 0–100, or null when no provider had data. */
  score: number | null
  verdict: Verdict
  size?: number
  className?: string
}

const SWEEP = 270
const START = 135

function point(c: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180
  return `${(c + r * Math.cos(rad)).toFixed(2)} ${(c + r * Math.sin(rad)).toFixed(2)}`
}

/** A 270° radial gauge whose arc sweeps to the score. */
export function ScoreGauge({ score, verdict, size = 176, className }: ScoreGaugeProps) {
  const stroke = Math.round(size * 0.075)
  const c = size / 2
  const r = c - stroke
  const arc = `M ${point(c, r, START)} A ${r} ${r} 0 1 1 ${point(c, r, START + SWEEP)}`
  const meta = VERDICT_META[verdict]
  const hasScore = score !== null
  const numberStyle = { fontSize: Math.round(size * 0.26) }
  const fraction = hasScore ? Math.min(100, Math.max(0, score)) / 100 : 0

  return (
    <div
      className={cn('relative shrink-0', className)}
      style={{ width: size, height: size }}
      {...(hasScore
        ? {
            role: 'meter',
            'aria-label': 'Threat score',
            'aria-valuemin': 0,
            'aria-valuemax': 100,
            'aria-valuenow': score,
            'aria-valuetext': `${score} out of 100, ${meta.label.toLowerCase()}`,
          }
        : { role: 'img', 'aria-label': 'Threat score: no data' })}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        aria-hidden
        className="overflow-visible"
      >
        <path
          d={arc}
          fill="none"
          stroke="var(--color-glass-strong)"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        {hasScore && fraction > 0 ? (
          <m.path
            d={arc}
            fill="none"
            stroke={meta.color}
            strokeWidth={stroke}
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 ${stroke}px color-mix(in srgb, ${meta.color} 45%, transparent))`,
            }}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: fraction }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        {hasScore ? (
          <>
            <CountUp
              value={score}
              durationMs={1100}
              style={numberStyle}
              className={cn('font-mono leading-none font-semibold tracking-tight', meta.text)}
            />
            <span className="mt-1.5 text-xs font-medium text-fg-muted">out of 100</span>
          </>
        ) : (
          <>
            <span className="font-mono leading-none font-semibold text-fg-muted" style={numberStyle}>
              —
            </span>
            <span className="mt-2 text-xs font-medium text-fg-muted">No data</span>
          </>
        )}
      </div>
    </div>
  )
}
