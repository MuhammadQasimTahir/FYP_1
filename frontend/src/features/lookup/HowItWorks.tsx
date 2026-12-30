import { ClipboardPaste, Layers, ShieldCheck } from 'lucide-react'

import { GlassCard } from '@/components/glass/GlassCard'
import { VerdictBadge } from '@/components/glass/VerdictBadge'
import { VERDICT_META, VERDICT_ORDER } from '@/lib/domain'

const STEPS = [
  {
    icon: ClipboardPaste,
    title: 'Paste an indicator',
    text: 'An IP, domain, URL, email address or MD5/SHA-1/SHA-256 hash. Defanged input is fine.',
  },
  {
    icon: Layers,
    title: 'Every source is checked at once',
    text: 'Seven threat intelligence services, and the reports in our own OSINT feed. Repeat answers from the services come from the cache.',
  },
  {
    icon: ShieldCheck,
    title: 'One verdict, with the evidence',
    text: 'The highest score counts, and at least two services must agree before we say malicious. Each source shows its own answer.',
  },
]

/** What the analyzer shows before the first lookup. */
export function HowItWorks() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <GlassCard>
        <h2 className="text-sm font-semibold tracking-wide text-fg-secondary">How it works</h2>
        <ol className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="glass-flat rounded-xl p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-lg bg-brand-300/12 font-mono text-xs text-brand-200">
                  {i + 1}
                </span>
                <step.icon className="size-4 text-brand-300" aria-hidden />
              </div>
              <p className="mt-3 font-medium text-fg">{step.title}</p>
              <p className="mt-1 text-sm text-fg-secondary">{step.text}</p>
            </li>
          ))}
        </ol>
      </GlassCard>
      <GlassCard>
        <h2 className="text-sm font-semibold tracking-wide text-fg-secondary">Verdicts</h2>
        <ul className="mt-4 space-y-3">
          {VERDICT_ORDER.map((v) => (
            <li key={v} className="flex items-start gap-3">
              <VerdictBadge verdict={v} size="sm" className="mt-0.5 w-28 justify-center" />
              <span className="text-sm text-fg-secondary">{VERDICT_META[v].description}</span>
            </li>
          ))}
        </ul>
      </GlassCard>
    </div>
  )
}
