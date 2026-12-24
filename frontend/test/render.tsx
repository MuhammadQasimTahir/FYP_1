import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { domMax, LazyMotion } from 'motion/react'
import type { ReactElement } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { createQueryClient } from '../src/app/query-client'
import { TooltipProvider } from '../src/components/ui/tooltip'

/** Render a screen inside the app's providers and a memory router. */
export function renderWithProviders(ui: ReactElement, { path = '/', route = '/' } = {}) {
  const queryClient = createQueryClient()
  const router = createMemoryRouter([{ path, element: ui }], { initialEntries: [route] })
  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domMax}>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </LazyMotion>
    </QueryClientProvider>,
  )
}
