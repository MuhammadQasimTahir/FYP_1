import type { HTMLAttributes } from 'react'

import { cn } from '@/lib/utils'

/** Placeholder block with a slow shimmer. */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn('skeleton-shimmer rounded-lg motion-safe:animate-shimmer', className)}
      {...props}
    />
  )
}
