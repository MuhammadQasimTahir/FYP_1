import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import * as m from 'motion/react-m'
import type { ReactNode } from 'react'
import { NavLink } from 'react-router'

import { appRoutes, type AppRoute, NAV_GROUP_LABELS, type NavGroup } from '@/app/routes'
import { useUiStore } from '@/app/ui-store'
import { LogoMark } from '@/components/layout/Logo'
import { Badge } from '@/components/ui/badge'
import { Tooltip } from '@/components/ui/tooltip'
import { MODULES } from '@/lib/domain'
import { cn } from '@/lib/utils'

const GROUPS: NavGroup[] = ['analyze', 'system', 'roadmap']

interface SidebarNavProps {
  collapsed: boolean
  onNavigate?: () => void
  footer?: ReactNode
}

function NavItem({
  route,
  collapsed,
  onNavigate,
}: {
  route: AppRoute
  collapsed: boolean
  onNavigate?: () => void
}) {
  const Icon = route.icon
  const moduleName = route.module ? MODULES[route.module] : undefined

  if (!route.enabled) {
    const tip = `Coming in ${route.module ?? 'a later module'}${moduleName ? ` · ${moduleName}` : ''}`
    return (
      <Tooltip content={collapsed ? `${route.title}: ${tip}` : tip} side="right">
        <div
          tabIndex={0}
          role="link"
          aria-disabled="true"
          aria-label={collapsed ? `${route.title}, coming soon` : undefined}
          className="flex h-10 cursor-not-allowed items-center gap-3 rounded-xl px-3 text-sm text-fg-muted outline-none"
        >
          <Icon className="size-[18px] shrink-0 opacity-70" aria-hidden />
          {collapsed ? null : (
            <>
              <span className="min-w-0 flex-1 truncate">
                {route.title}
                <span className="sr-only">, coming soon in</span>
              </span>
              {route.module ? (
                <Badge size="sm" variant="outline">
                  {route.module}
                </Badge>
              ) : null}
            </>
          )}
        </div>
      </Tooltip>
    )
  }

  return (
    <Tooltip content={route.title} side="right" enabled={collapsed}>
      <NavLink
        to={route.path}
        end={route.path === '/'}
        onClick={onNavigate}
        aria-label={collapsed ? route.title : undefined}
        className={({ isActive }) =>
          cn(
            'relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors',
            isActive ? 'text-fg' : 'text-fg-secondary hover:bg-glass hover:text-fg',
          )
        }
      >
        {({ isActive }) => (
          <>
            {isActive ? (
              <m.span
                layoutId="nav-active"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                className="absolute inset-0 rounded-xl border border-glass-border-hover bg-glass-strong shadow-glass"
              >
                <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-full bg-brand-200" />
              </m.span>
            ) : null}
            <Icon className="relative size-[18px] shrink-0" aria-hidden />
            {collapsed ? null : <span className="relative truncate">{route.title}</span>}
          </>
        )}
      </NavLink>
    </Tooltip>
  )
}

/** The navigation list. Shared by the desktop sidebar and the mobile sheet. */
export function SidebarNav({ collapsed, onNavigate, footer }: SidebarNavProps) {
  return (
    <div className="flex h-full flex-col">
      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {GROUPS.map((group) => {
          const items = appRoutes.filter((r) => r.nav && r.group === group)
          if (items.length === 0) return null
          return (
            <div key={group}>
              {collapsed ? (
                <div className="mx-3 mb-2 h-px bg-glass-border" aria-hidden />
              ) : (
                <p className="mb-2 px-3 text-[11px] font-semibold tracking-[0.12em] text-fg-muted uppercase">
                  {NAV_GROUP_LABELS[group]}
                </p>
              )}
              <ul className="space-y-1">
                {items.map((route) => (
                  <li key={route.id}>
                    <NavItem route={route} collapsed={collapsed} onNavigate={onNavigate} />
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>
      {footer ? <div className="p-3">{footer}</div> : null}
    </div>
  )
}

export function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <LogoMark />
      {collapsed ? null : (
        <div className="min-w-0">
          <p className="truncate text-[15px] leading-tight font-semibold text-fg">ThreatLens</p>
          <p className="truncate text-xs text-fg-muted">Threat intelligence</p>
        </div>
      )}
    </div>
  )
}

/** Desktop sidebar, collapsible to an icon rail. Hidden below the lg breakpoint. */
export function Sidebar({ footer }: { footer?: (collapsed: boolean) => ReactNode }) {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggle = useUiStore((s) => s.toggleSidebar)

  return (
    <aside
      className={cn(
        'glass sticky top-0 z-30 hidden h-dvh shrink-0 flex-col rounded-none border-y-0 border-l-0 transition-[width] duration-300 ease-out lg:flex',
        collapsed ? 'w-[76px]' : 'w-[264px]',
      )}
    >
      <div className={cn('flex h-16 items-center gap-2 px-4', collapsed && 'justify-center px-0')}>
        {collapsed ? null : <Brand collapsed={false} />}
        <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="right">
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className={cn(
              'rounded-lg p-2 text-fg-secondary transition-colors hover:bg-glass hover:text-fg',
              !collapsed && 'ml-auto',
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-[18px]" />
            ) : (
              <PanelLeftClose className="size-[18px]" />
            )}
          </button>
        </Tooltip>
      </div>
      <SidebarNav collapsed={collapsed} footer={footer?.(collapsed)} />
    </aside>
  )
}
