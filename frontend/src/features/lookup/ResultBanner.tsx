import { Info, KeyRound, type LucideIcon, RefreshCw, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { Button, buttonVariants } from '@/components/ui/button'
import type { LookupResponse } from '@/lib/api'
import { describeProviderResult, providerMeta, STATUS_META } from '@/lib/domain'

interface ResultBannerProps {
  result: LookupResponse
  onRerun?: () => void
}

/** Explains a result that is incomplete: some sources failed, none answered, or no keys are set. */
export function ResultBanner({ result, onRerun }: ResultBannerProps) {
  const { providers } = result
  const reported = result.osint.length > 0
  const errored = providers.filter((p) => p.status === 'error' || p.status === 'rate_limited')
  const answered = providers.filter((p) => STATUS_META[p.status].answered)
  // Shodan and WHOIS need no key, so they can answer even when nothing is set up.
  const withKey = providers.filter((p) => providerMeta(p.provider).envVar !== null)
  const noKeys =
    withKey.some((p) => p.status === 'skipped') &&
    withKey.every((p) => p.status === 'skipped' || p.status === 'unsupported')

  if (noKeys) {
    return (
      <Banner
        icon={KeyRound}
        title="No API keys are configured on the server"
        action={
          <Link to="/providers" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            How to add keys
          </Link>
        }
      >
        {reported
          ? 'Every service that can give a score was skipped, so the verdict comes only from our own OSINT feed.'
          : 'Every source that can give a score was skipped, so there is no verdict yet.'}{' '}
        Add the keys to the backend <span className="font-mono">.env</span> and restart it.
      </Banner>
    )
  }

  if (errored.length === 0) return null

  const partial = answered.length > 0 || reported
  return (
    <Banner
      icon={partial ? Info : TriangleAlert}
      title={partial ? 'Partial result' : 'No source could answer'}
      action={
        onRerun ? (
          <Button variant="secondary" size="sm" onClick={onRerun}>
            <RefreshCw />
            Run again
          </Button>
        ) : null
      }
    >
      <ul className="space-y-0.5">
        {errored.map((p) => (
          <li key={p.provider}>
            <span className="font-medium text-fg">{providerMeta(p.provider).name}</span> did not answer.{' '}
            {describeProviderResult(p).headline}
          </li>
        ))}
      </ul>
      <p className="mt-1">
        {partial
          ? 'The verdict is based on the sources that did answer.'
          : 'There is no verdict. Try again in a moment.'}
      </p>
    </Banner>
  )
}

function Banner({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: LucideIcon
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div
      role="status"
      className="glass-flat flex flex-col gap-3 rounded-2xl border-brand-300/30 p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <div className="flex min-w-0 flex-1 gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-brand-200" aria-hidden />
        <div className="min-w-0 text-sm text-fg-secondary">
          <p className="font-semibold text-fg">{title}</p>
          <div className="mt-1">{children}</div>
        </div>
      </div>
      {action ? <div className="shrink-0 pl-8 sm:pl-0">{action}</div> : null}
    </div>
  )
}
