import type { ReactNode } from 'react'

import { GradientText } from '@/components/glass/GradientText'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        <GradientText as="h1" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </GradientText>
        {description ? <p className="mt-1.5 max-w-2xl text-sm text-fg-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
