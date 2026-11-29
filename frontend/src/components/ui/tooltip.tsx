import { Tooltip as TooltipPrimitive } from 'radix-ui'
import { type ComponentProps, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

export const TooltipProvider = TooltipPrimitive.Provider

export function TooltipContent({
  className,
  sideOffset = 8,
  ...props
}: ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          'z-50 max-w-xs rounded-lg border border-glass-border bg-ink-900/95 px-2.5 py-1.5 text-xs text-fg shadow-glass data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-fade-in data-[state=instant-open]:animate-fade-in',
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  )
}

interface SimpleTooltipProps {
  content: ReactNode
  children: ReactNode
  side?: ComponentProps<typeof TooltipPrimitive.Content>['side']
  /** Render the tooltip only when this is true (for example, a collapsed sidebar). */
  enabled?: boolean
}

/** Tooltip around a single focusable child. */
export function Tooltip({ content, children, side = 'top', enabled = true }: SimpleTooltipProps) {
  if (!enabled) return <>{children}</>
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipContent side={side}>{content}</TooltipContent>
    </TooltipPrimitive.Root>
  )
}
