import { Command } from 'cmdk'
import { ArrowRight, Clock, ScanSearch, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { appRoutes } from '@/app/routes'
import { useUiStore } from '@/app/ui-store'
import { VerdictBadge } from '@/components/glass/VerdictBadge'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useHistoryStore } from '@/features/history/store'
import type { LookupNavigationState } from '@/features/lookup/LookupPage'
import { IOC_TYPE_META } from '@/lib/domain'
import { defang } from '@/lib/format'
import { guessIocType } from '@/lib/ioc-hint'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)
const SHORTCUT_LABEL = IS_MAC ? '⌘K' : 'Ctrl K'

const itemClass =
  'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-fg-secondary outline-none data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-60 data-[selected=true]:bg-glass-strong data-[selected=true]:text-fg'

/** Ctrl+K / ⌘K: jump to a page, open a recent lookup, or analyze whatever was typed. */
export function CommandPalette() {
  const open = useUiStore((s) => s.commandOpen)
  const setOpen = useUiStore((s) => s.setCommandOpen)
  // Select the stable array, then slice: a selector that returns a new array re-renders forever.
  const entries = useHistoryStore((s) => s.entries)
  const recent = entries.slice(0, 5)
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(!useUiStore.getState().commandOpen)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [setOpen])

  const close = () => {
    setOpen(false)
    setSearch('')
  }
  const go = (to: string, state?: LookupNavigationState) => {
    close()
    void navigate(to, state ? { state } : undefined)
  }

  const term = search.trim()
  const hint = guessIocType(term)
  const pages = appRoutes.filter((r) => r.nav && r.enabled)
  const roadmap = appRoutes.filter((r) => r.nav && !r.enabled)

  // An indicator goes first so Enter analyzes it; a word goes last so Enter opens the matching page.
  const looksLikeIoc = hint.type !== null
  const analyzeGroup = term ? (
    <Command.Group heading="Analyze" forceMount>
      <Command.Item
        value={`analyze ${term}`}
        forceMount
        onSelect={() => go('/lookup', { ioc: term })}
        className={itemClass}
      >
        <ScanSearch className="size-4 shrink-0 text-brand-300" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          Analyze <span className="font-mono text-fg">{term}</span>
        </span>
        {hint.type ? <Badge size="sm">{IOC_TYPE_META[hint.type].label}</Badge> : null}
        <ArrowRight className="size-4 shrink-0 text-fg-muted" aria-hidden />
      </Command.Item>
    </Command.Group>
  ) : null

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setOpen(true)
        else close()
      }}
    >
      <DialogContent aria-describedby={undefined} className="w-[min(94vw,620px)] overflow-hidden p-0">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <Command
          label="Command palette"
          loop
          className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-[0.12em] [&_[cmdk-group-heading]]:text-fg-muted [&_[cmdk-group-heading]]:uppercase"
        >
          <div className="flex items-center gap-3 border-b border-glass-border px-4">
            <Search className="size-4 shrink-0 text-brand-300" aria-hidden />
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder="Search pages, or paste an indicator to analyze"
              className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-muted"
            />
            <kbd className="hidden rounded-md border border-glass-border px-1.5 py-0.5 font-mono text-[11px] text-fg-muted sm:block">
              Esc
            </kbd>
          </div>
          <Command.List className="max-h-[min(60vh,440px)] overflow-y-auto p-2">
            <Command.Empty className="px-3 py-8 text-center text-sm text-fg-secondary">
              Nothing matches.
            </Command.Empty>

            {looksLikeIoc ? analyzeGroup : null}

            <Command.Group heading="Pages">
              {pages.map((r) => (
                <Command.Item
                  key={r.id}
                  value={`${r.title} ${r.description}`}
                  onSelect={() => go(r.path)}
                  className={itemClass}
                >
                  <r.icon className="size-4 shrink-0 text-brand-300" aria-hidden />
                  <span className="flex-1 text-fg">{r.title}</span>
                  <span className="hidden truncate text-xs text-fg-muted sm:block">{r.description}</span>
                </Command.Item>
              ))}
            </Command.Group>

            {recent.length > 0 ? (
              <Command.Group heading="Recent lookups">
                {recent.map((e) => (
                  <Command.Item
                    key={e.id}
                    value={`recent ${e.ioc} ${e.id}`}
                    onSelect={() => go(`/lookups/${e.id}`)}
                    className={itemClass}
                  >
                    <Clock className="size-4 shrink-0 text-brand-300" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-mono text-fg">
                      {e.ioc_type === 'md5' || e.ioc_type === 'sha1' || e.ioc_type === 'sha256'
                        ? e.ioc
                        : defang(e.ioc)}
                    </span>
                    <VerdictBadge verdict={e.verdict} size="sm" />
                  </Command.Item>
                ))}
              </Command.Group>
            ) : null}

            {term && !looksLikeIoc ? analyzeGroup : null}

            <Command.Group heading="Coming soon">
              {roadmap.map((r) => (
                <Command.Item key={r.id} value={`${r.title} soon`} disabled className={itemClass}>
                  <r.icon className="size-4 shrink-0" aria-hidden />
                  <span className="flex-1">{r.title}</span>
                  {r.module ? (
                    <Badge size="sm" variant="outline">
                      {r.module}
                    </Badge>
                  ) : null}
                </Command.Item>
              ))}
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

/** The top-bar button that opens the palette. */
export function CommandTrigger() {
  const setOpen = useUiStore((s) => s.setCommandOpen)
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={`Search or look up (${SHORTCUT_LABEL})`}
      aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}
      className="glass-flat flex h-9 items-center gap-2 rounded-full px-3 text-sm text-fg-secondary transition-colors hover:border-glass-border-hover hover:text-fg"
    >
      <Search className="size-4" aria-hidden />
      <span className="hidden md:inline">Search or look up</span>
      <kbd className="hidden rounded-md border border-glass-border px-1.5 font-mono text-[11px] text-fg-muted sm:block">
        {SHORTCUT_LABEL}
      </kbd>
    </button>
  )
}
