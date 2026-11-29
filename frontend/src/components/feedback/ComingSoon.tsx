import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { GlassCard } from '@/components/glass/GlassCard'
import { Badge } from '@/components/ui/badge'
import { MODULES, type ModuleTag } from '@/lib/domain'

interface ComingSoonProps {
  module: ModuleTag
  icon: LucideIcon
  title: string
  description: ReactNode
  height?: number
}

/** A tasteful placeholder for a feature that has a home in the UI but is not built yet. */
export function ComingSoon({ module, icon: Icon, title, description, height = 320 }: ComingSoonProps) {
  return (
    <GlassCard padding="none" className="overflow-hidden" style={{ minHeight: height }}>
      <div
        aria-hidden
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'linear-gradient(rgb(204 204 255 / 0.06) 1px, transparent 1px), linear-gradient(90deg, rgb(204 204 255 / 0.06) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          maskImage: 'radial-gradient(ellipse at center, black 20%, transparent 75%)',
        }}
      />
      <div
        className="relative flex h-full flex-col items-center justify-center gap-3 p-8 text-center"
        style={{ minHeight: height }}
      >
        <div className="grid size-12 place-items-center rounded-2xl border border-glass-border bg-glass">
          <Icon className="size-5 text-brand-300" aria-hidden />
        </div>
        <Badge variant="outline">
          {module} · {MODULES[module]}
        </Badge>
        <h2 className="text-lg font-semibold text-fg">{title}</h2>
        <p className="max-w-md text-sm text-fg-secondary">{description}</p>
      </div>
    </GlassCard>
  )
}
