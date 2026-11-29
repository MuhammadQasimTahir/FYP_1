import { AnimatedBackground } from '@/components/glass/AnimatedBackground'
import { LogoMark } from '@/components/layout/Logo'

/** Shown for the moment the first page's code is loading. */
export function AppLoading() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading ThreatLens">
      <AnimatedBackground />
      <LogoMark className="size-12 motion-safe:animate-pulse-soft" />
    </div>
  )
}
