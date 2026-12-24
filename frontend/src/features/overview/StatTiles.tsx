import { Activity, type LucideIcon, ShieldAlert, ShieldCheck, ShieldX, Timer } from 'lucide-react'
import * as m from 'motion/react-m'

import { CountUp } from '@/components/glass/CountUp'
import { GlassCard } from '@/components/glass/GlassCard'
import type { HistoryStats } from '@/features/history/stats'
import { formatDuration } from '@/lib/format'

interface Tile {
  label: string
  value: number | null
  display?: string
  hint: string
  icon: LucideIcon
}

export function StatTiles({ stats }: { stats: HistoryStats }) {
  const tiles: Tile[] = [
    {
      label: 'Lookups this session',
      value: stats.thisSession,
      hint: `${stats.total.toLocaleString()} in local history`,
      icon: Activity,
    },
    { label: 'Malicious', value: stats.byVerdict.malicious, hint: 'Score 60 or more', icon: ShieldX },
    { label: 'Suspicious', value: stats.byVerdict.suspicious, hint: 'Score 10 to 59', icon: ShieldAlert },
    { label: 'Clean', value: stats.byVerdict.clean, hint: 'Score under 10', icon: ShieldCheck },
    {
      label: 'Average response',
      value: null,
      display: stats.averageMs === null ? '—' : formatDuration(stats.averageMs),
      hint: 'Measured in this browser (NFR-01)',
      icon: Timer,
    },
  ]

  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
      {tiles.map((tile, i) => (
        <m.li
          key={tile.label}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.05, duration: 0.3 }}
          className={i === 0 ? 'col-span-2 md:col-span-1' : undefined}
        >
          <GlassCard interactive padding="sm" className="h-full p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-fg-secondary">{tile.label}</p>
              <tile.icon className="size-4 shrink-0 text-brand-300" aria-hidden />
            </div>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-fg">
              {tile.value === null ? tile.display : <CountUp value={tile.value} />}
            </p>
            <p className="mt-1 text-xs text-fg-muted">{tile.hint}</p>
          </GlassCard>
        </m.li>
      ))}
    </ul>
  )
}
