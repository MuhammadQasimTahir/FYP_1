import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLAttributes, Ref } from 'react'

import { cn } from '@/lib/utils'

const glassCard = cva('relative rounded-2xl', {
  variants: {
    variant: {
      /** Top-level panel. */
      default: 'glass',
      /** Panel nested inside another card. */
      flat: 'glass-flat',
    },
    interactive: {
      true: 'transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-glass-border-hover hover:shadow-glow motion-reduce:hover:translate-y-0',
      false: '',
    },
    padding: {
      none: '',
      sm: 'p-4',
      md: 'p-5 sm:p-6',
      lg: 'p-6 sm:p-8',
    },
  },
  defaultVariants: { variant: 'default', interactive: false, padding: 'md' },
})

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof glassCard> {
  ref?: Ref<HTMLDivElement>
}

export function GlassCard({ className, variant, interactive, padding, children, ...props }: GlassCardProps) {
  return (
    <div className={cn(glassCard({ variant, interactive, padding }), className)} {...props}>
      {children}
    </div>
  )
}
