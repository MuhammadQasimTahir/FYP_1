import { cva, type VariantProps } from 'class-variance-authority'
import { type HTMLMotionProps } from 'motion/react'
import * as m from 'motion/react-m'

import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,filter] duration-150 select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'border border-brand-300/30 bg-brand-gradient text-white shadow-glow hover:border-brand-200/50 hover:brightness-115',
        secondary: 'glass-flat text-fg hover:border-glass-border-hover hover:bg-glass-strong',
        ghost: 'text-fg-secondary hover:bg-glass hover:text-fg',
        outline: 'border border-glass-border text-fg-secondary hover:border-glass-border-hover hover:text-fg',
      },
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
        icon: 'size-9',
        'icon-sm': 'size-8 rounded-lg',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)

export interface ButtonProps extends HTMLMotionProps<'button'>, VariantProps<typeof buttonVariants> {}

/**
 * Button with spring press feedback. For a link that looks like a button, put
 * `buttonVariants()` on the link's className instead.
 */
export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return (
    <m.button
      type={type}
      whileTap={{ scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}
