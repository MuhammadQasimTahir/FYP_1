import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { useCallback, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { ErrorState } from '@/components/feedback/ErrorState'
import { PageHeader } from '@/components/layout/PageHeader'
import { normalizeError } from '@/lib/api'

import { useLookupMutation } from './hooks'
import { HowItWorks } from './HowItWorks'
import { LookupForm } from './LookupForm'
import { LookupResult } from './LookupResult'
import { ScanningPanel } from './ScanningPanel'

/** Other screens open the analyzer with `navigate('/lookup', { state: { ioc } })` to run a lookup. */
export interface LookupNavigationState {
  ioc?: string
}

const fade = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.22 },
}

export default function LookupPage() {
  const { mutate, reset, data, error, variables, isPending, isError, isSuccess, submittedAt } =
    useLookupMutation()
  const controller = useRef<AbortController | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const incoming = (location.state as LookupNavigationState | null)?.ioc

  const run = useCallback(
    (ioc: string) => {
      controller.current?.abort()
      const next = new AbortController()
      controller.current = next
      mutate({ ioc, signal: next.signal })
    },
    [mutate],
  )

  // A lookup handed over from another screen runs once, then the state is cleared
  // so a page refresh does not repeat it.
  useEffect(() => {
    if (!incoming) return
    run(incoming)
    void navigate('.', { replace: true, state: null })
  }, [incoming, run, navigate])

  const friendly = isError ? normalizeError(error) : null
  const fieldErrors = friendly?.status === 422 ? friendly.fieldMessages : []

  return (
    <div className="space-y-6">
      <PageHeader
        title="IOC Analyzer"
        description="Enrich one indicator across every threat intelligence source and get a single verdict."
      />

      <LookupForm
        key={incoming ?? 'form'}
        defaultValue={incoming ?? variables?.ioc ?? ''}
        onSubmit={run}
        busy={isPending}
        serverErrors={fieldErrors}
        autoFocus
      />

      <AnimatePresence mode="wait" initial={false}>
        {isPending ? (
          <m.div key="scanning" {...fade}>
            <ScanningPanel
              ioc={variables.ioc}
              startedAt={submittedAt}
              onCancel={() => {
                controller.current?.abort()
              }}
            />
          </m.div>
        ) : isSuccess ? (
          <m.div key={`result-${data.result.id}`} {...fade}>
            <LookupResult result={data.result} durationMs={data.durationMs} onRerun={run} />
          </m.div>
        ) : friendly && fieldErrors.length === 0 ? (
          <m.div key="error" {...fade}>
            <ErrorState
              error={friendly}
              onRetry={() => {
                if (variables) run(variables.ioc)
              }}
              retryLabel={friendly.kind === 'aborted' ? 'Run it again' : 'Try again'}
            >
              {friendly.kind === 'aborted' ? null : (
                <button
                  type="button"
                  onClick={reset}
                  className="text-sm text-fg-secondary underline-offset-4 hover:underline"
                >
                  Dismiss
                </button>
              )}
            </ErrorState>
          </m.div>
        ) : (
          <m.div key="idle" {...fade}>
            <HowItWorks />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}
