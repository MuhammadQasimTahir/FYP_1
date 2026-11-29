import { Link2, ScanSearch, SearchX } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useHistoryStore } from '@/features/history/store'
import { normalizeError } from '@/lib/api'
import { copyText } from '@/lib/clipboard'

import { useLookupQuery } from './hooks'
import type { LookupNavigationState } from './LookupPage'
import { LookupResult } from './LookupResult'

function parseId(raw: string | undefined): number | undefined {
  if (!raw || !/^\d{1,12}$/.test(raw)) return undefined
  const id = Number(raw)
  return id > 0 ? id : undefined
}

/** A saved lookup at a shareable address: /lookups/:id. */
export default function LookupDetailPage() {
  const params = useParams()
  const id = parseId(params.id)
  const query = useLookupQuery(id)
  const durationMs = useHistoryStore((s) => s.entries.find((e) => e.id === id)?.durationMs)
  const navigate = useNavigate()

  const header = (
    <PageHeader
      title={id ? `Lookup #${id}` : 'Lookup'}
      description="A saved lookup. Share this address to show someone the same result."
      actions={
        id ? (
          <Button
            size="sm"
            onClick={() => {
              copyText(window.location.href).then(
                () => toast.success('Copied link'),
                () => toast.error('Could not copy'),
              )
            }}
          >
            <Link2 />
            Copy link
          </Button>
        ) : null
      }
    />
  )

  if (id === undefined || (query.isError && normalizeError(query.error).status === 404)) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState
          icon={SearchX}
          title={id === undefined ? 'That is not a lookup address' : `Lookup #${id} does not exist`}
          description="It may belong to a different ThreatLens server, or the database was reset."
        >
          <Link to="/history" className={buttonVariants({ variant: 'secondary' })}>
            Open history
          </Link>
          <Link to="/lookup" className={buttonVariants({ variant: 'primary' })}>
            <ScanSearch />
            Analyze an IOC
          </Link>
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {header}
      {query.isPending ? (
        <DetailSkeleton />
      ) : query.isError ? (
        <ErrorState error={normalizeError(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <LookupResult
          result={query.data}
          durationMs={durationMs}
          showPermalink={false}
          onRerun={(ioc) => {
            const state: LookupNavigationState = { ioc }
            void navigate('/lookup', { state })
          }}
        />
      )}
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading lookup">
      <GlassCard padding="lg" className="flex flex-col gap-8 md:flex-row md:items-center">
        <Skeleton className="mx-auto size-44 rounded-full md:mx-0" />
        <div className="flex-1 space-y-4">
          <Skeleton className="h-11 w-44 rounded-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-5 w-2/3" />
        </div>
      </GlassCard>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <GlassCard key={i} className="space-y-3">
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-2 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </GlassCard>
        ))}
      </div>
    </div>
  )
}
