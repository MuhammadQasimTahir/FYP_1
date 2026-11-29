import { cn } from '@/lib/utils'

export type StatusTone = 'online' | 'offline' | 'checking'

const TONE: Record<StatusTone, string> = {
  online: 'bg-clean',
  offline: 'bg-malicious',
  checking: 'bg-brand-300',
}

/** A small status light. Online pulses gently. Always pair it with a text label. */
export function StatusDot({ tone, className }: { tone: StatusTone; className?: string }) {
  return (
    <span aria-hidden className={cn('relative inline-flex size-2.5 shrink-0', className)}>
      {tone === 'online' ? (
        <span className={cn('absolute inset-0 rounded-full motion-safe:animate-ping-soft', TONE[tone])} />
      ) : null}
      <span
        className={cn(
          'relative inline-flex size-2.5 rounded-full',
          TONE[tone],
          tone === 'checking' && 'motion-safe:animate-pulse-soft',
        )}
      />
    </span>
  )
}
