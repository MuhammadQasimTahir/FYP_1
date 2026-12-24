import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { GlassCard } from '@/components/glass/GlassCard'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: ReactNode
  children?: ReactNode
  className?: string
}

export function EmptyState({ icon: Icon, title, description, children, className }: EmptyStateProps) {
  return (
    <GlassCard padding="lg" className={cn('text-center', className)}>
      <div className="mx-auto grid size-12 place-items-center rounded-2xl border border-glass-border bg-glass">
        <Icon className="size-5 text-brand-300" aria-hidden />
      </div>
      <h2 className="mt-4 text-base font-semibold text-fg">{title}</h2>
      {description ? (
        <p className="mx-auto mt-1.5 max-w-md text-sm text-fg-secondary">{description}</p>
      ) : null}
      {children ? <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </GlassCard>
  )
}
