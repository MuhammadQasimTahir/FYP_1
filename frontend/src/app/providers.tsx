import { LazyMotion, MotionConfig } from 'motion/react'
import { type ReactNode } from 'react'
import { Toaster } from 'sonner'

import { TooltipProvider } from '@/components/ui/tooltip'

const loadMotionFeatures = () => import('@/app/motion-features').then((m) => m.default)

/** App-wide context. reducedMotion="user" turns off movement for people who ask for less. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={250}>
          {children}
          <Toaster
            theme="dark"
            position="bottom-right"
            toastOptions={{
              className: '!glass !rounded-xl !text-fg !font-sans',
            }}
          />
        </TooltipProvider>
      </MotionConfig>
    </LazyMotion>
  )
}
