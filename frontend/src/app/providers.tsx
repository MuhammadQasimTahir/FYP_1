import { QueryClientProvider } from '@tanstack/react-query'
import { LazyMotion, MotionConfig } from 'motion/react'
import { lazy, type ReactNode, Suspense, useState } from 'react'

import { AuthProvider } from '@/app/auth/AuthProvider'
import { createQueryClient } from '@/app/query-client'
import { TooltipProvider } from '@/components/ui/tooltip'

// Toasts only follow user actions, so their code loads after first paint.
const Toaster = lazy(() => import('sonner').then((m) => ({ default: m.Toaster })))

const loadMotionFeatures = () => import('@/app/motion-features').then((m) => m.default)

/** App-wide context. reducedMotion="user" turns off movement for people who ask for less. */
export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient)
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <LazyMotion features={loadMotionFeatures} strict>
          <MotionConfig reducedMotion="user">
            <TooltipProvider delayDuration={250}>
              {children}
              <Suspense fallback={null}>
                <Toaster
                  theme="dark"
                  position="bottom-right"
                  toastOptions={{ className: '!glass !rounded-xl !text-fg !font-sans' }}
                />
              </Suspense>
            </TooltipProvider>
          </MotionConfig>
        </LazyMotion>
      </AuthProvider>
    </QueryClientProvider>
  )
}
