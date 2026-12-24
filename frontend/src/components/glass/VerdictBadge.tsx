import { cva } from 'class-variance-authority'

import type { Verdict } from '@/lib/api'
import { VERDICT_META } from '@/lib/domain'
import { cn } from '@/lib/utils'

const badge = cva('inline-flex items-center rounded-full border font-semibold whitespace-nowrap', {
  variants: {
    size: {
      sm: 'h-6 gap-1 px-2 text-xs [&_svg]:size-3.5',
      md: 'h-8 gap-1.5 px-3 text-sm [&_svg]:size-4',
      lg: 'h-11 gap-2 px-4 text-lg tracking-tight [&_svg]:size-5',
    },
  },
  defaultVariants: { size: 'md' },
})

interface VerdictBadgeProps {
  verdict: Verdict
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

/** Verdict label with its icon and colour. Never colour alone. */
export function VerdictBadge({ verdict, size = 'md', className }: VerdictBadgeProps) {
  const meta = VERDICT_META[verdict]
  const Icon = meta.icon
  return (
    <span
      role="img"
      aria-label={`Verdict: ${meta.label}`}
      className={cn(badge({ size }), meta.text, meta.border, meta.bg, size === 'lg' && meta.glow, className)}
    >
      <Icon aria-hidden />
      <span aria-hidden>{meta.label}</span>
    </span>
  )
}
