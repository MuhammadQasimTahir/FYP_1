import { providerMeta } from '@/lib/domain'
import { cn } from '@/lib/utils'

/** The provider's initials in a small accent-tinted tile. */
export function ProviderAvatar({ provider, className }: { provider: string; className?: string }) {
  const meta = providerMeta(provider)
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-lg bg-brand-tint font-mono text-[11px] font-semibold text-brand-200',
        className,
      )}
    >
      {meta.initials}
    </span>
  )
}
