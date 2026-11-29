import { type ElementType, type HTMLAttributes } from 'react'

import { cn } from '@/lib/utils'

interface GradientTextProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType
}

/** White-to-periwinkle accent text for headings. */
export function GradientText({ as: Tag = 'span', className, ...props }: GradientTextProps) {
  return <Tag className={cn('text-gradient-accent', className)} {...props} />
}
