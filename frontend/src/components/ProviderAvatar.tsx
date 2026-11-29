import { providerMeta } from '@/lib/domain'
import { cn } from '@/lib/utils'

/** The provider's initials in a small brand-gradient tile. */
export function ProviderAvatar({ provider, className }: { provider: string; className?: string }) {
  const meta = providerMeta(provider)
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-lg border border-brand-300/25 bg-brand-gradient font-mono text-[11px] font-semibold text-white',
        className,
      )}
    >
      {meta.initials}
    </span>
  )
}
