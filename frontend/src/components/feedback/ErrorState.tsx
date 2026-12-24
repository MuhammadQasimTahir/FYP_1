import { CircleSlash, RefreshCw, TriangleAlert, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'

import { GlassCard } from '@/components/glass/GlassCard'
import { Button } from '@/components/ui/button'
import type { FriendlyError } from '@/lib/api'

function ErrorIcon({ kind }: { kind: FriendlyError['kind'] }) {
  const className = 'size-5 text-brand-200'
  if (kind === 'network') return <WifiOff className={className} aria-hidden />
  if (kind === 'aborted') return <CircleSlash className={className} aria-hidden />
  return <TriangleAlert className={className} aria-hidden />
}

interface ErrorStateProps {
  error: FriendlyError
  onRetry?: () => void
  retryLabel?: string
  children?: ReactNode
}

/** A calm card explaining what went wrong, with a retry when it could help. */
export function ErrorState({ error, onRetry, retryLabel = 'Try again', children }: ErrorStateProps) {
  return (
    <GlassCard role="alert" padding="lg" className="text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-2xl border border-glass-border bg-glass">
        <ErrorIcon kind={error.kind} />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-fg">{error.title}</h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-fg-secondary">{error.message}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {onRetry && error.retryable ? (
          <Button variant="primary" onClick={onRetry}>
            <RefreshCw />
            {retryLabel}
          </Button>
        ) : null}
        {children}
      </div>
    </GlassCard>
  )
}
