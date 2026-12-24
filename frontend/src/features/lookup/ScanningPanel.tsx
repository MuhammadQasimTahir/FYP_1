import { X } from 'lucide-react'
import * as m from 'motion/react-m'
import { useEffect, useState } from 'react'

import { GlassCard } from '@/components/glass/GlassCard'
import { ProviderAvatar } from '@/components/ProviderAvatar'
import { Button } from '@/components/ui/button'
import { KNOWN_PROVIDERS, providerMeta } from '@/lib/domain'

import { LOOKUP_TIMEOUT_MS } from './api'

interface ScanningPanelProps {
  ioc: string
  /** When the request was sent (ms since epoch). */
  startedAt: number
  onCancel: () => void
}

/**
 * The honest in-progress state. The API answers all at once, so this shows that
 * every source is being asked and how long it has been, never a fake partial result.
 */
export function ScanningPanel({ ioc, startedAt, onCancel }: ScanningPanelProps) {
  const [now, setNow] = useState(startedAt)
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now())
    }, 100)
    return () => {
      clearInterval(id)
    }
  }, [])
  const elapsed = Math.max(0, now - startedAt)
  const seconds = Math.floor(elapsed / 1000)

  return (
    <GlassCard padding="none" className="overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-transparent via-brand-200/[0.07] to-transparent motion-safe:animate-scan" />
      </div>
      <div className="relative flex flex-col items-center gap-6 p-6 sm:flex-row sm:p-8">
        <Radar />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="text-sm font-medium text-fg-secondary">Analyzing</p>
          <p className="mt-1 font-mono text-lg break-all text-fg sm:text-xl">{ioc}</p>
          <p className="mt-2 text-sm text-fg-muted">
            Every source is asked at once. AlienVault OTX can be slow and may take up to 25 seconds. The
            lookup stops after {LOOKUP_TIMEOUT_MS / 1000} seconds.
          </p>
          <ul
            className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start"
            aria-label="Sources being queried"
          >
            {KNOWN_PROVIDERS.map((p, i) => (
              <m.li
                key={p}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                className="glass-flat flex items-center gap-2 rounded-full py-1 pr-3 pl-1"
              >
                <ProviderAvatar provider={p} className="size-7 rounded-full text-[9px]" />
                <span className="text-sm text-fg">{providerMeta(p).name}</span>
                <span
                  className="text-xs text-fg-muted motion-safe:animate-pulse-soft"
                  style={{ animationDelay: `${i * 200}ms` }}
                >
                  querying
                </span>
              </m.li>
            ))}
          </ul>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-3">
          <p className="font-mono text-3xl font-semibold text-fg tabular-nums" aria-hidden>
            {(elapsed / 1000).toFixed(1)}
            <span className="ml-0.5 text-base text-fg-muted">s</span>
          </p>
          <span className="sr-only" role="status" aria-live="polite">
            Analyzing, {seconds} {seconds === 1 ? 'second' : 'seconds'} so far
          </span>
          <Button variant="outline" size="sm" onClick={onCancel}>
            <X />
            Cancel
          </Button>
        </div>
      </div>
    </GlassCard>
  )
}

function Radar() {
  return (
    <div aria-hidden className="relative size-28 shrink-0 sm:size-32">
      <div className="absolute inset-0 rounded-full border border-brand-500/60" />
      <div className="absolute inset-[18%] rounded-full border border-brand-500/45" />
      <div className="absolute inset-[36%] rounded-full border border-brand-500/35" />
      <div className="absolute inset-y-0 left-1/2 w-px bg-brand-500/30" />
      <div className="absolute inset-x-0 top-1/2 h-px bg-brand-500/30" />
      <div
        className="absolute inset-0 rounded-full motion-safe:animate-radar"
        style={{ background: 'conic-gradient(from 0deg, rgb(204 204 255 / 0.35), transparent 28%)' }}
      />
      <div className="absolute top-1/2 left-1/2 size-2.5 -translate-1/2 rounded-full bg-brand-200 shadow-glow" />
      <span className="absolute top-[24%] left-[64%] size-1.5 rounded-full bg-brand-200 motion-safe:animate-pulse-soft" />
      <span
        className="absolute top-[62%] left-[28%] size-1.5 rounded-full bg-brand-300 motion-safe:animate-pulse-soft"
        style={{ animationDelay: '600ms' }}
      />
    </div>
  )
}
