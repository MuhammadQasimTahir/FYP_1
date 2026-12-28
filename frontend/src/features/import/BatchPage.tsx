import { ChevronRight, FileUp, Info, Play, SearchX } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'

import { DefangedIoc } from '@/components/DefangedIoc'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { GlassCard } from '@/components/glass/GlassCard'
import { VerdictBadge } from '@/components/glass/VerdictBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { type BatchDetail, type BatchRow, normalizeError } from '@/lib/api'
import { IOC_TYPE_META, providerMeta } from '@/lib/domain'
import { formatDateTime } from '@/lib/format'

import { useBatchQuery, useContinueMutation } from './hooks'
import { METHOD_LABELS, plural, STATE_LABELS } from './labels'

/** The results of one import, filled in as the sources answer: /import/:id. */
export default function BatchPage() {
  const { id = '' } = useParams()
  const query = useBatchQuery(id)
  const resume = useContinueMutation(id)
  const batch = query.data

  if (!batch) {
    const failure = query.isError ? normalizeError(query.error) : null
    // A 422 means that the address does not hold an id at all.
    const missing = failure?.status === 404 || failure?.status === 422
    return (
      <div className="space-y-6">
        <PageHeader title="Import results" />
        {missing ? (
          <EmptyState
            icon={SearchX}
            title="This import does not exist"
            description="The database may have been reset."
          >
            <Link to="/import" className={buttonVariants({ variant: 'primary' })}>
              New import
            </Link>
          </EmptyState>
        ) : failure ? (
          <ErrorState error={failure} onRetry={() => void query.refetch()} />
        ) : (
          <GlassCard role="status" aria-label="Loading import" className="space-y-3">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-40 w-full" />
          </GlassCard>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Import results"
        description={`${METHOD_LABELS[batch.method]} import of ${plural(batch.valid_count, 'indicator')} on ${formatDateTime(batch.submitted_at)}. ${plural(batch.rejected_count, 'row')} rejected.`}
        actions={
          <>
            {batch.state === 'stopped' ? (
              <Button
                variant="primary"
                disabled={resume.isPending}
                onClick={() =>
                  resume.mutate(undefined, { onError: () => toast.error('Could not continue the import') })
                }
              >
                <Play />
                Continue
              </Button>
            ) : null}
            <Link to="/import" className={buttonVariants({ variant: 'secondary' })}>
              <FileUp />
              New import
            </Link>
          </>
        }
      />

      <Progress batch={batch} />

      <GlassCard padding="none">
        <div className="overflow-x-auto p-2 sm:p-3">
          <table className="w-full min-w-[44rem] table-fixed text-sm">
            <thead>
              <tr className="border-b border-glass-border text-left text-xs text-fg-muted">
                <th scope="col" className="w-14 px-3 py-3 font-medium">
                  Row
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Indicator
                </th>
                <th scope="col" className="w-24 px-3 py-3 font-medium">
                  Type
                </th>
                <th scope="col" className="w-64 px-3 py-3 font-medium">
                  Verdict
                </th>
                <th scope="col" className="w-20 px-3 py-3 text-right font-medium">
                  Score
                </th>
                <th scope="col" className="w-12 px-3">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {batch.rows.map((row) => (
                <ResultRow key={row.row} row={row} running={batch.state === 'running'} />
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  )
}

function ResultRow({ row, running }: { row: BatchRow; running: boolean }) {
  return (
    <tr className="border-b border-glass-border/60">
      <td className="px-3 py-3 font-mono text-fg-muted">{row.row}</td>
      <td className="px-3 py-3">
        <DefangedIoc ioc={row.ioc} type={row.ioc_type} />
      </td>
      <td className="px-3 py-3">
        <Badge size="sm" variant="outline">
          {IOC_TYPE_META[row.ioc_type].label}
        </Badge>
      </td>
      <td className="px-3 py-3">
        {row.verdict ? (
          <div className="flex flex-wrap items-center gap-2">
            <VerdictBadge verdict={row.verdict} size="sm" />
            {row.waiting_for.length > 0 ? (
              <span className="text-xs text-fg-muted">without {names(row.waiting_for)}</span>
            ) : null}
          </div>
        ) : (
          <span className="text-fg-muted">{running ? 'Looking up' : 'Not looked up'}</span>
        )}
      </td>
      <td className="px-3 py-3 text-right font-mono text-fg">{row.score ?? '—'}</td>
      <td className="px-3 py-3 text-right">
        {row.lookup_id ? (
          <Link
            to={`/lookups/${row.lookup_id}`}
            aria-label={`Open the lookup of ${row.ioc}`}
            className="inline-flex rounded-lg p-1.5 text-fg-muted transition-colors hover:text-fg"
          >
            <ChevronRight className="size-4" />
          </Link>
        ) : null}
      </td>
    </tr>
  )
}

function Progress({ batch }: { batch: BatchDetail }) {
  const { finished_count: finished, valid_count: total, state } = batch
  const waiting = [...new Set(batch.rows.flatMap((r) => r.waiting_for))]
  return (
    <GlassCard className="space-y-3">
      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="font-medium text-fg" aria-live="polite">
          {finished} of {plural(total, 'indicator')} finished
        </p>
        <Badge variant={state === 'running' ? 'info' : 'outline'}>{STATE_LABELS[state]}</Badge>
      </div>
      <div
        role="progressbar"
        aria-label="Indicators finished"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={finished}
        className="h-1.5 overflow-hidden rounded-full bg-glass-strong"
      >
        <div
          className="h-full rounded-full bg-brand-300 transition-[width] duration-500"
          style={{ width: `${(100 * finished) / Math.max(1, total)}%` }}
        />
      </div>
      {state !== 'done' ? (
        <p className="flex items-start gap-2 text-sm text-fg-secondary">
          <Info className="mt-0.5 size-4 shrink-0 text-brand-200" aria-hidden />
          {explain(state, waiting)}
        </p>
      ) : null}
    </GlassCard>
  )
}

function explain(state: BatchDetail['state'], waiting: string[]): string {
  if (state === 'stopped') {
    return waiting.length > 0
      ? `${names(waiting)} did not accept more requests, probably because the daily free limit is used up. Press Continue later to finish.`
      : 'This import stopped before it finished. Press Continue to look up the rest.'
  }
  return waiting.length > 0
    ? `Waiting for the free limit of ${names(waiting)}. It is asked again every minute, and the verdicts update by themselves. You can close this page.`
    : 'The sources are being asked. You can close this page and come back later.'
}

function names(providers: string[]): string {
  return providers.map((p) => providerMeta(p).name).join(' and ')
}
