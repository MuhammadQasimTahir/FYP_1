import { Search } from 'lucide-react'
import { useUiStore } from '@/app/ui-store'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)
const SHORTCUT_LABEL = IS_MAC ? '⌘K' : 'Ctrl K'

/** The top-bar button that opens the palette. */
export function CommandTrigger() {
  const setOpen = useUiStore((s) => s.setCommandOpen)
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}
      className="glass-flat flex h-9 items-center gap-2 rounded-full px-3 text-sm text-fg-secondary transition-colors hover:border-glass-border-hover hover:text-fg"
    >
      <Search className="size-4" aria-hidden />
      <span className="sr-only md:not-sr-only">Search or look up</span>
      <kbd className="hidden rounded-md border border-glass-border px-1.5 font-mono text-[11px] text-fg-muted sm:block">
        {SHORTCUT_LABEL}
      </kbd>
    </button>
  )
}
