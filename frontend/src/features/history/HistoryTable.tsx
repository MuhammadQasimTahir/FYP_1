import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from 'lucide-react'
import { Link, useNavigate } from 'react-router'

import { DefangedIoc } from '@/components/DefangedIoc'
import { VerdictBadge } from '@/components/glass/VerdictBadge'
import { Badge } from '@/components/ui/badge'
import { IOC_TYPE_META } from '@/lib/domain'
import { formatDateTime, formatDuration, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { HistoryEntry } from './store'

export type SortKey = 'time' | 'score' | 'verdict' | 'type' | 'duration'
export interface Sort {
  key: SortKey
  dir: 'asc' | 'desc'
}

interface HistoryTableProps {
  entries: HistoryEntry[]
  sort: Sort
  onSort: (key: SortKey) => void
}

const COLUMNS: { key: SortKey | null; label: string; className?: string }[] = [
  { key: 'verdict', label: 'Verdict', className: 'w-36' },
  { key: null, label: 'Indicator' },
  { key: 'type', label: 'Type', className: 'w-28' },
  { key: 'score', label: 'Score', className: 'w-24 text-right' },
  { key: 'duration', label: 'Response', className: 'w-28 text-right' },
  { key: 'time', label: 'When', className: 'w-36' },
]

/** Desktop table and a card list for small screens. Rows open the saved lookup. */
export function HistoryTable({ entries, sort, onSort }: HistoryTableProps) {
  const navigate = useNavigate()
  const open = (id: number) => void navigate(`/lookups/${id}`)

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-glass-border text-left text-xs text-fg-muted">
              {COLUMNS.map((col) => {
                const active = col.key !== null && sort.key === col.key
                return (
                  <th
                    key={col.label}
                    scope="col"
                    className={cn('px-3 py-3 font-medium', col.className)}
                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {col.key ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (col.key) onSort(col.key)
                        }}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md transition-colors hover:text-fg',
                          active && 'text-fg',
                          col.className?.includes('text-right') && 'flex-row-reverse',
                        )}
                      >
                        {col.label}
                        {active ? (
                          sort.dir === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : (
                            <ArrowDown className="size-3.5" aria-hidden />
                          )
                        ) : (
                          <ArrowUpDown className="size-3.5 opacity-50" aria-hidden />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                )
              })}
              <th scope="col" className="w-12 px-3">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr
                key={e.id}
                onClick={() => open(e.id)}
                className="group cursor-pointer border-b border-glass-border/60 transition-colors hover:bg-glass"
              >
                <td className="px-3 py-3">
                  <VerdictBadge verdict={e.verdict} size="sm" />
                </td>
                <td className="px-3 py-3">
                  <DefangedIoc ioc={e.ioc} type={e.ioc_type} />
                </td>
                <td className="px-3 py-3">
                  <Badge size="sm" variant="outline">
                    {IOC_TYPE_META[e.ioc_type].label}
                  </Badge>
                </td>
                <td className="px-3 py-3 text-right font-mono text-fg">{e.score ?? '—'}</td>
                <td className="px-3 py-3 text-right font-mono text-fg-secondary">
                  {formatDuration(e.durationMs)}
                </td>
                <td className="px-3 py-3 text-fg-secondary">
                  <time dateTime={e.created_at} title={formatDateTime(e.created_at)}>
                    {formatRelative(e.created_at)}
                  </time>
                </td>
                <td className="px-3 py-3 text-right">
                  <Link
                    to={`/lookups/${e.id}`}
                    onClick={(ev) => ev.stopPropagation()}
                    aria-label={`Open lookup ${e.id} for ${e.ioc}`}
                    className="inline-flex rounded-lg p-1.5 text-fg-muted transition-colors group-hover:text-fg"
                  >
                    <ChevronRight className="size-4" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2 md:hidden">
        {entries.map((e) => (
          <li key={e.id}>
            <Link
              to={`/lookups/${e.id}`}
              className="glass-flat flex items-center gap-3 rounded-xl p-3 transition-colors hover:border-glass-border-hover"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <VerdictBadge verdict={e.verdict} size="sm" />
                  <span className="font-mono text-xs text-fg-secondary">{e.score ?? '—'}</span>
                </div>
                <DefangedIoc ioc={e.ioc} type={e.ioc_type} className="text-sm" />
                <p className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                  <span>{IOC_TYPE_META[e.ioc_type].label}</span>
                  <span aria-hidden>·</span>
                  <time dateTime={e.created_at}>{formatRelative(e.created_at)}</time>
                  <span aria-hidden>·</span>
                  <span>{formatDuration(e.durationMs)}</span>
                </p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-fg-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
