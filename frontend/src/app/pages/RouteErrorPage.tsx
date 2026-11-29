import { RefreshCw, TriangleAlert } from 'lucide-react'
import { isRouteErrorResponse, useRouteError } from 'react-router'

import { AnimatedBackground } from '@/components/glass/AnimatedBackground'
import { GlassCard } from '@/components/glass/GlassCard'
import { Button } from '@/components/ui/button'

function describe(error: unknown): string {
  if (isRouteErrorResponse(error)) return `${error.status} ${error.statusText}`
  if (error instanceof Error) return error.message
  return 'Unknown error'
}

/** Shown when a page fails to load or crashes, for example after a deploy changed the code chunks. */
export function RouteErrorPage() {
  const error = useRouteError()
  if (import.meta.env.DEV) console.error(error)

  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <AnimatedBackground />
      <GlassCard glow padding="lg" className="w-full max-w-lg text-center">
        <div className="relative">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl border border-glass-border bg-glass">
            <TriangleAlert className="size-6 text-brand-200" aria-hidden />
          </div>
          <h1 className="mt-5 text-xl font-semibold text-fg">This page hit a problem</h1>
          <p className="mt-2 text-sm text-fg-secondary">
            Reloading usually fixes it. Your lookup history is safe.
          </p>
          <p className="mt-4 rounded-lg border border-glass-border bg-glass px-3 py-2 font-mono text-xs break-words text-fg-secondary">
            {describe(error)}
          </p>
          <Button variant="primary" className="mt-6" onClick={() => window.location.reload()}>
            <RefreshCw />
            Reload
          </Button>
        </div>
      </GlassCard>
    </div>
  )
}
