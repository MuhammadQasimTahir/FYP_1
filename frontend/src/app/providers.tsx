import { QueryClientProvider } from '@tanstack/react-query'
import { LazyMotion, MotionConfig } from 'motion/react'
import { type ReactNode, useState } from 'react'
import { Toaster } from 'sonner'

import { AuthProvider } from '@/app/auth/AuthProvider'
import { createQueryClient } from '@/app/query-client'
import { TooltipProvider } from '@/components/ui/tooltip'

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
              <Toaster
                theme="dark"
                position="bottom-right"
                toastOptions={{ className: '!glass !rounded-xl !text-fg !font-sans' }}
              />
            </TooltipProvider>
          </MotionConfig>
        </LazyMotion>
      </AuthProvider>
    </QueryClientProvider>
  )
}
