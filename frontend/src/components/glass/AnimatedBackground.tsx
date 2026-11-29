import { useEffect } from 'react'

// A tiny SVG noise tile, inlined so the page makes no extra request.
const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")"

/**
 * Fixed, layered app background: ink base, faint dot grid, two slowly drifting
 * brand-colour blobs and a noise texture. Drift stops when the tab is hidden and
 * is turned off entirely for people who prefer reduced motion.
 */
export function AnimatedBackground() {
  useEffect(() => {
    const root = document.documentElement
    const sync = () => {
      if (document.hidden) root.dataset.tabHidden = ''
      else delete root.dataset.tabHidden
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ink-950">
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage: 'radial-gradient(rgb(204 204 255 / 0.13) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
          maskImage: 'radial-gradient(ellipse at 50% 0%, black 30%, transparent 75%)',
        }}
      />
      <div className="bg-animated absolute -top-[18%] -left-[12%] h-[60vmax] w-[60vmax] rounded-full bg-brand-500 opacity-[0.22] blur-[120px] motion-safe:animate-drift-a" />
      <div className="bg-animated absolute -right-[16%] -bottom-[24%] h-[58vmax] w-[58vmax] rounded-full bg-brand-900 opacity-[0.55] blur-[120px] motion-safe:animate-drift-b" />
      <div className="absolute inset-0 opacity-[0.05] mix-blend-overlay" style={{ backgroundImage: NOISE }} />
    </div>
  )
}
