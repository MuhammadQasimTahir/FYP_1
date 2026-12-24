import { ProviderAvatar } from '@/components/ProviderAvatar'
import { providerMeta } from '@/lib/domain'

import { parseReason } from './result-utils'

/** One row per reason, in the order the backend gave them. */
export function ReasonsTimeline({ reasons }: { reasons: string[] }) {
  if (reasons.length === 0) {
    return <p className="text-sm text-fg-secondary">No source returned evidence for this indicator.</p>
  }
  return (
    <ol className="relative space-y-5">
      <span aria-hidden className="absolute top-2 bottom-2 left-[17px] w-px bg-glass-border" />
      {reasons.map((reason, i) => {
        const { provider, text } = parseReason(reason)
        return (
          <li key={i} className="relative flex gap-4">
            {provider ? (
              <ProviderAvatar provider={provider} className="relative" />
            ) : (
              <span className="relative grid size-9 place-items-center rounded-lg border border-glass-border bg-ink-900 text-xs text-fg-muted">
                {i + 1}
              </span>
            )}
            <div className="min-w-0 pt-1.5">
              {provider ? (
                <p className="text-sm font-semibold text-fg">{providerMeta(provider).name}</p>
              ) : null}
              <p className="mt-0.5 text-sm break-words text-fg-secondary">{text}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
