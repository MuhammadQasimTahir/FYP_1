import { Pie, PieChart, Tooltip } from 'recharts'

import type { Verdict } from '@/lib/api'
import { chartPalette, VERDICT_META, VERDICT_ORDER } from '@/lib/domain'

interface VerdictDonutProps {
  byVerdict: Record<Verdict, number>
}

/** Share of each verdict in local history. Lazy-loaded so Recharts stays out of the first paint. */
export default function VerdictDonut({ byVerdict }: VerdictDonutProps) {
  const data = VERDICT_ORDER.map((v) => ({
    name: VERDICT_META[v].label,
    verdict: v,
    value: byVerdict[v],
    fill: chartPalette.verdict[v],
  }))
  const total = data.reduce((sum, d) => sum + d.value, 0)
  const summary = data.map((d) => `${d.name} ${d.value}`).join(', ')

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <figure className="relative shrink-0" aria-label={`Verdicts in local history: ${summary}`}>
        <PieChart width={200} height={200}>
          <Pie
            data={
              total > 0 ? data : [{ name: 'None', verdict: 'unknown', value: 1, fill: chartPalette.grid }]
            }
            dataKey="value"
            nameKey="name"
            innerRadius={66}
            outerRadius={92}
            paddingAngle={total > 0 ? 3 : 0}
            stroke="none"
            isAnimationActive
            animationDuration={700}
          />
          {total > 0 ? (
            <Tooltip
              cursor={false}
              contentStyle={{
                background: chartPalette.tooltipBg,
                border: `1px solid ${chartPalette.grid}`,
                borderRadius: 12,
                color: chartPalette.text,
                fontSize: 12,
              }}
              itemStyle={{ color: chartPalette.text }}
            />
          ) : null}
        </PieChart>
        <figcaption className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-3xl font-semibold text-fg">{total}</span>
          <span className="text-xs text-fg-muted">lookups</span>
        </figcaption>
      </figure>
      <ul className="grid w-full grid-cols-2 gap-3 sm:grid-cols-1">
        {data.map((d) => {
          const Icon = VERDICT_META[d.verdict].icon
          return (
            <li key={d.verdict} className="flex items-center gap-2 text-sm">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: chartPalette.verdict[d.verdict] }}
              />
              <Icon className="size-4 text-fg-muted" aria-hidden />
              <span className="text-fg-secondary">{d.name}</span>
              <span className="ml-auto font-mono text-fg">{d.value}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
