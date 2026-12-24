import { useEffect } from 'react'

import { useUiStore } from '@/app/ui-store'

/** Ctrl+K / ⌘K toggles the command palette. Kept tiny so the palette's own code can load on demand. */
export function useCommandShortcut(): void {
  const setOpen = useUiStore((s) => s.setCommandOpen)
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
}
