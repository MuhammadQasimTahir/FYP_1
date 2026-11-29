import { useEffect } from 'react'
import { useLocation } from 'react-router'

import { useUiStore } from '@/app/ui-store'
import { AnimatedBackground } from '@/components/glass/AnimatedBackground'
import { CommandPalette, CommandTrigger } from '@/components/layout/CommandPalette'
import { PageTransition } from '@/components/layout/PageTransition'
import { Brand, Sidebar, SidebarNav } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { ApiStatusCard, HealthIndicator } from '@/features/health'

/** The frame around every page: background, sidebar, top bar and animated content area. */
export function AppShell() {
  const { pathname } = useLocation()
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen)
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen)

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-ink-900 px-3 py-2 text-sm text-fg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <AnimatedBackground />
      <CommandPalette />
      <Sidebar footer={(collapsed) => <ApiStatusCard collapsed={collapsed} />} />

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" aria-describedby={undefined} className="p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-16 items-center px-4">
            <Brand collapsed={false} />
          </div>
          <SidebarNav
            collapsed={false}
            onNavigate={() => setMobileNavOpen(false)}
            footer={<ApiStatusCard collapsed={false} />}
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar>
          <CommandTrigger />
          <HealthIndicator />
        </Topbar>
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8"
        >
          <PageTransition />
        </main>
      </div>
    </div>
  )
}
