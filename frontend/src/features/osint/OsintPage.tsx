import { RefreshCw, Rss, SearchX } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ENTITY_TYPES, type EntityType, normalizeError, type OsintSource } from '@/lib/api'
import { formatRelative } from '@/lib/format'

import type { FeedFilter } from './api'
import { FeedItem } from './FeedItem'
import { useCollectMutation, useItemsQuery, useSourcesQuery } from './hooks'
import { ENTITY_META } from './labels'
import { SourceHealth } from './SourceHealth'

const NO_FILTER: FeedFilter = { sourceId: null, entityType: null }

/** What the open sources report, newest first (UC-22). */
export default function OsintPage() {
  const [filter, setFilter] = useState(NO_FILTER)
  const sourcesQuery = useSourcesQuery()
  const itemsQuery = useItemsQuery(filter)
  const collect = useCollectMutation()

  const sources = sourcesQuery.data ?? []
  const items = itemsQuery.data?.pages.flatMap((page) => page.items)
  const running = sources.some((s) => s.running)
  const filtering = filter.sourceId !== null || filter.entityType !== null
  const failed = sourcesQuery.error ?? itemsQuery.error

  return (
    <div className="space-y-6">
      <PageHeader
        title="OSINT Feed"
        description="Threat reports collected from open sources on a schedule. Repeats are removed."
        actions={
          <Button
            variant="primary"
            disabled={running || collect.isPending || sources.every((s) => s.state === 'no_key')}
            onClick={() =>
              collect.mutate(undefined, {
                onError: (error) => toast.error(normalizeError(error).message),
              })
            }
          >
            <RefreshCw className={running ? 'motion-safe:animate-spin' : undefined} />
            {running ? 'Collecting' : 'Collect now'}
          </Button>
        }
      />

      {sources.length > 0 ? <SourceHealth sources={sources} /> : null}

      {!items && failed ? (
        <ErrorState
          error={normalizeError(failed)}
          onRetry={() => {
            void sourcesQuery.refetch()
            void itemsQuery.refetch()
          }}
        />
      ) : !items ? (
        <GlassCard role="status" aria-label="Loading the feed" className="space-y-3">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-40 w-full" />
        </GlassCard>
      ) : items.length === 0 && !filtering ? (
        <EmptyState icon={Rss} title="No items yet" description={whenNext(sources)} />
      ) : (
        <GlassCard padding="none">
          <div className="flex flex-col gap-3 border-b border-glass-border p-4 sm:flex-row">
            <label htmlFor="osint-source" className="sr-only">
              Filter by source
            </label>
            <Select
              id="osint-source"
              value={filter.sourceId ?? ''}
              onChange={(e) =>
                setFilter({ ...filter, sourceId: e.target.value ? Number(e.target.value) : null })
              }
              className="sm:w-48"
            >
              <option value="">All sources</option>
              {sources.map((s) => (
                <option key={s.source_id} value={s.source_id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <label htmlFor="osint-entity" className="sr-only">
              Filter by what is mentioned
            </label>
            <Select
              id="osint-entity"
              value={filter.entityType ?? ''}
              onChange={(e) =>
                setFilter({ ...filter, entityType: (e.target.value || null) as EntityType | null })
              }
              className="sm:w-56"
            >
              <option value="">Mentions anything</option>
              {ENTITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  Mentions: {ENTITY_META[type].label}
                </option>
              ))}
            </Select>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <SearchX className="size-6 text-brand-300" aria-hidden />
              <p className="text-sm text-fg-secondary">No items match these filters.</p>
              <Button size="sm" onClick={() => setFilter(NO_FILTER)}>
                Clear filters
              </Button>
            </div>
          ) : (
            <ul aria-label="Collected items">
              {items.map((item) => (
                <FeedItem key={item.item_id} item={item} />
              ))}
            </ul>
          )}

          {itemsQuery.hasNextPage ? (
            <div className="border-t border-glass-border p-4 text-center">
              <Button
                size="sm"
                disabled={itemsQuery.isFetchingNextPage}
                onClick={() => void itemsQuery.fetchNextPage()}
              >
                {itemsQuery.isFetchingNextPage ? 'Loading' : 'Show more'}
              </Button>
            </div>
          ) : null}
        </GlassCard>
      )}
    </div>
  )
}

function whenNext(sources: OsintSource[]): string {
  if (sources.some((s) => s.running))
    return 'The sources are being asked now. New items appear here by themselves.'
  if (sources.length > 0 && sources.every((s) => s.state === 'no_key'))
    return 'No source has a key yet, so nothing is collected. The cards above say which key to add.'
  const next = sources.flatMap((s) => (s.next_run_at ? [s.next_run_at] : [])).sort()[0]
  return next && Date.parse(next) > Date.now()
    ? `The next collection starts ${formatRelative(next)}.`
    : 'Press Collect now to ask the sources.'
}
