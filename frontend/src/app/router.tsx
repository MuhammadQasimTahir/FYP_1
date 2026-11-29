import { createBrowserRouter, type RouteObject } from 'react-router'

import { AppShell } from '@/app/layouts/AppShell'
import { AppLoading } from '@/app/pages/AppLoading'
import { RouteErrorPage } from '@/app/pages/RouteErrorPage'
import { appRoutes } from '@/app/routes'

export interface RouteHandle {
  routeId: string
}

function toRouteObject(route: (typeof appRoutes)[number]): RouteObject | null {
  const { load } = route
  if (!route.enabled || !load) return null
  const handle: RouteHandle = { routeId: route.id }
  const lazy = async () => ({ Component: (await load()).default })
  return route.path === '/' ? { index: true, lazy, handle } : { path: route.path.slice(1), lazy, handle }
}

const children: RouteObject[] = [
  ...appRoutes.map(toRouteObject).filter((r): r is RouteObject => r !== null),
  {
    path: '*',
    handle: { routeId: 'not-found' } satisfies RouteHandle,
    lazy: async () => ({ Component: (await import('@/app/pages/NotFoundPage')).default }),
  },
]

export const router = createBrowserRouter([
  { path: '/', Component: AppShell, ErrorBoundary: RouteErrorPage, HydrateFallback: AppLoading, children },
])
