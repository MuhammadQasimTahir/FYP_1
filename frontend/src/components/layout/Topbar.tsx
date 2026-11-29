import { ChevronRight, Menu } from 'lucide-react'
import { type ReactNode } from 'react'
import { Link, useMatches, useParams } from 'react-router'

import { type RouteHandle } from '@/app/router'
import { findRoute } from '@/app/routes'
import { useUiStore } from '@/app/ui-store'

function isRouteHandle(handle: unknown): handle is RouteHandle {
  return typeof handle === 'object' && handle !== null && 'routeId' in handle
}

function useCurrentTitle(): string {
  const matches = useMatches()
  const { id } = useParams()
  const handle = [...matches].reverse().find((m) => isRouteHandle(m.handle))?.handle
  if (!isRouteHandle(handle)) return ''
  if (handle.routeId === 'not-found') return 'Not found'
  if (handle.routeId === 'lookup-detail' && id) return `Lookup #${id}`
  return findRoute(handle.routeId)?.title ?? ''
}

interface TopbarProps {
  /** Right-hand slot: search trigger, API health. */
  children?: ReactNode
}

export function Topbar({ children }: TopbarProps) {
  const title = useCurrentTitle()
  const openMobileNav = useUiStore((s) => s.setMobileNavOpen)

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-glass-border bg-ink-950/60 px-4 backdrop-blur-xl sm:px-6">
      <button
        type="button"
        onClick={() => openMobileNav(true)}
        aria-label="Open navigation"
        className="-ml-1 rounded-lg p-2 text-fg-secondary transition-colors hover:bg-glass hover:text-fg lg:hidden"
      >
        <Menu className="size-5" />
      </button>
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex items-center gap-1.5 text-sm">
          <li className="hidden sm:block">
            <Link to="/" className="text-fg-muted transition-colors hover:text-fg">
              ThreatLens
            </Link>
          </li>
          <li aria-hidden className="hidden text-fg-muted sm:block">
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page" className="truncate font-medium text-fg">
            {title}
          </li>
        </ol>
      </nav>
      <div className="flex items-center gap-2">{children}</div>
    </header>
  )
}
