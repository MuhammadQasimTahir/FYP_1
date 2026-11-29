import { ArrowRight, SearchX } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import { GlassCard } from '@/components/glass/GlassCard'
import { GradientText } from '@/components/glass/GradientText'
import { buttonVariants } from '@/components/ui/button'

export default function NotFoundPage() {
  const { pathname } = useLocation()
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <GlassCard glow padding="lg" className="w-full max-w-lg text-center">
        <div className="relative">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl border border-glass-border bg-glass">
            <SearchX className="size-6 text-brand-300" aria-hidden />
          </div>
          <GradientText as="p" className="mt-6 font-mono text-6xl font-semibold tracking-tight">
            404
          </GradientText>
          <h1 className="mt-2 text-xl font-semibold text-fg">Nothing at this address</h1>
          <p className="mt-2 text-sm break-all text-fg-secondary">
            <span className="font-mono">{pathname}</span> is not a page in ThreatLens.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link to="/" className={buttonVariants({ variant: 'secondary' })}>
              Go to Overview
            </Link>
            <Link to="/lookup" className={buttonVariants({ variant: 'primary' })}>
              Analyze an IOC
              <ArrowRight />
            </Link>
          </div>
        </div>
      </GlassCard>
    </div>
  )
}
