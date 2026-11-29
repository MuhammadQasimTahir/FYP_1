import { ArrowRight, HardDrive, History, Search, SearchX, Trash2 } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { EmptyState } from '@/components/feedback/EmptyState'
import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { IOC_TYPES, type IocType, type Verdict } from '@/lib/api'
import { IOC_TYPE_META, VERDICT_META, VERDICT_ORDER } from '@/lib/domain'
import { refang } from '@/lib/ioc-hint'
import { cn } from '@/lib/utils'

import { HistoryTable, type Sort, type SortKey } from './HistoryTable'
import { HISTORY_LIMIT, type HistoryEntry, useHistoryStore } from './store'

const VERDICT_RANK: Record<Verdict, number> = { malicious: 3, suspicious: 2, clean: 1, unknown: 0 }

function compare(a: HistoryEntry, b: HistoryEntry, key: SortKey): number {
  switch (key) {
    case 'time':
      return a.savedAt - b.savedAt
    case 'score':
      return (a.score ?? -1) - (b.score ?? -1)
    case 'verdict':
      return VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict]
    case 'type':
      return a.ioc_type.localeCompare(b.ioc_type)
    case 'duration':
      return a.durationMs - b.durationMs
  }
}

export default function HistoryPage() {
  const entries = useHistoryStore((s) => s.entries)
  const clear = useHistoryStore((s) => s.clear)
  const [query, setQuery] = useState('')
  const [verdict, setVerdict] = useState<Verdict | 'all'>('all')
  const [type, setType] = useState<IocType | 'all'>('all')
  const [sort, setSort] = useState<Sort>({ key: 'time', dir: 'desc' })
  const deferredQuery = useDeferredValue(query)

  const counts = useMemo(() => {
    const c: Record<Verdict, number> = { malicious: 0, suspicious: 0, clean: 0, unknown: 0 }
    for (const e of entries) c[e.verdict] += 1
    return c
  }, [entries])

  const visible = useMemo(() => {
    const needle = refang(deferredQuery).toLowerCase()
    const filtered = entries.filter(
      (e) =>
        (verdict === 'all' || e.verdict === verdict) &&
        (type === 'all' || e.ioc_type === type) &&
        (!needle || e.ioc.toLowerCase().includes(needle)),
    )
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => dir * compare(a, b, sort.key) || b.savedAt - a.savedAt)
  }, [entries, deferredQuery, verdict, type, sort])

  const filtering = query !== '' || verdict !== 'all' || type !== 'all'
  const resetFilters = () => {
    setQuery('')
    setVerdict('all')
    setType('all')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="History"
        description={`Lookups made in this browser, newest first (up to ${HISTORY_LIMIT}). The server keeps every lookup but has no list endpoint yet, so this list lives here.`}
        actions={
          <>
            <Badge variant="outline">
              <HardDrive aria-hidden />
              Local history
            </Badge>
            {entries.length > 0 ? (
              <ConfirmDialog
                trigger={
                  <Button size="sm" variant="outline">
                    <Trash2 />
                    Clear history
                  </Button>
                }
                title="Clear local history?"
                description={`This removes all ${entries.length} lookups from this browser. The lookups stay on the server and their permalinks keep working.`}
                confirmLabel="Clear history"
                onConfirm={() => {
                  clear()
                  toast.success('History cleared')
                }}
              />
            ) : null}
          </>
        }
      />

      {entries.length === 0 ? (
        <EmptyState
          icon={History}
          title="No lookups yet"
          description="Every lookup you make in this browser appears here, so you can open it again later."
        >
          <Link to="/lookup" className={buttonVariants({ variant: 'primary' })}>
            Analyze an IOC
            <ArrowRight />
          </Link>
        </EmptyState>
      ) : (
        <GlassCard padding="none">
          <div className="flex flex-col gap-3 border-b border-glass-border p-4 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted"
                aria-hidden
              />
              <label htmlFor="history-search" className="sr-only">
                Search indicators
              </label>
              <Input
                id="history-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search indicators"
                className="w-full pl-9 font-mono"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <div role="group" aria-label="Filter by verdict" className="flex flex-wrap gap-1.5">
              {(['all', ...VERDICT_ORDER] as const).map((v) => {
                const active = verdict === v
                const label = v === 'all' ? 'All' : VERDICT_META[v].label
                const count = v === 'all' ? entries.length : counts[v]
                return (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setVerdict(v)}
                    className={cn(
                      'flex h-9 items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors',
                      active
                        ? 'border-glass-border-hover bg-glass-strong text-fg'
                        : 'border-glass-border text-fg-secondary hover:text-fg',
                    )}
                  >
                    {label}
                    <span className="font-mono text-xs text-fg-muted">{count}</span>
                  </button>
                )
              })}
            </div>
            <label htmlFor="history-type" className="sr-only">
              Filter by type
            </label>
            <Select
              id="history-type"
              value={type}
              onChange={(e) => setType(e.target.value as IocType | 'all')}
              className="lg:w-40"
            >
              <option value="all">All types</option>
              {IOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {IOC_TYPE_META[t].label}
                </option>
              ))}
            </Select>
          </div>

          <div className="p-2 sm:p-3">
            {visible.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <SearchX className="size-6 text-brand-300" aria-hidden />
                <p className="text-sm text-fg-secondary">No lookups match these filters.</p>
                <Button size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              </div>
            ) : (
              <HistoryTable
                entries={visible}
                sort={sort}
                onSort={(key) =>
                  setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }))
                }
              />
            )}
          </div>

          <p className="border-t border-glass-border px-4 py-3 text-xs text-fg-muted" aria-live="polite">
            {filtering
              ? `Showing ${visible.length} of ${entries.length} lookups`
              : `${entries.length} ${entries.length === 1 ? 'lookup' : 'lookups'}`}
          </p>
        </GlassCard>
      )}
    </div>
  )
}
