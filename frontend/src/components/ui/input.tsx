import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

export const fieldClass =
  'glass-flat h-10 rounded-xl px-3 text-sm text-fg outline-none transition-[border-color,box-shadow] placeholder:text-fg-muted focus-visible:border-glass-border-hover focus-visible:shadow-glow'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(fieldClass, className)} {...props} />
}

/** Native select, styled to match. Native keeps it accessible and keyboard-friendly everywhere. */
export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(fieldClass, 'cursor-pointer bg-ink-900 pr-8 [&>option]:bg-ink-900', className)}
      {...props}
    >
      {children}
    </select>
  )
}
