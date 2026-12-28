import { KeyRound, ShieldAlert } from 'lucide-react'
import { useMemo } from 'react'

import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'
import { providerObservations } from '@/features/history/stats'
import { useHistoryStore } from '@/features/history/store'
import { KNOWN_PROVIDERS, providerMeta } from '@/lib/domain'

import { ProviderStatusGrid } from './ProviderStatusGrid'

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-2 overflow-x-auto rounded-lg border border-glass-border bg-ink-950/70 px-3 py-2 font-mono text-xs text-fg">
      {children}
    </pre>
  )
}

/** The sources that need a key. The others work without any setup. */
const WITH_KEY = KNOWN_PROVIDERS.map((p) => providerMeta(p)).filter((meta) => meta.envVar !== null)

export default function ProvidersPage() {
  const entries = useHistoryStore((s) => s.entries)
  const observations = useMemo(() => providerObservations(entries), [entries])
  const envLines = WITH_KEY.map((meta) => `${meta.envVar}=your-key-here`).join('\n')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Providers"
        description="The threat intelligence sources the server asks on every lookup, and how they have answered in this browser."
      />

      <ProviderStatusGrid observations={observations} />

      <GlassCard>
        <div className="flex items-center gap-2">
          <KeyRound className="size-5 text-brand-200" aria-hidden />
          <h2 className="text-lg font-semibold text-fg">How to add API keys</h2>
        </div>
        <p className="mt-2 max-w-3xl text-sm text-fg-secondary">
          Keys live only in the backend’s <span className="font-mono">.env</span> file. This app never sees or
          stores them. A source without a key is skipped, and the others keep working. Shodan and WHOIS need
          no key.
        </p>
        <ol className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <li className="glass-flat rounded-xl p-4">
            <p className="font-medium text-fg">1. Get the free keys</p>
            <ul className="mt-2 space-y-1.5 text-sm text-fg-secondary">
              {WITH_KEY.map((meta) => (
                <li key={meta.name}>
                  <span className="text-fg">{meta.name}:</span> {meta.signup}
                </li>
              ))}
            </ul>
          </li>
          <li className="glass-flat rounded-xl p-4">
            <p className="font-medium text-fg">2. Put them in .env</p>
            <p className="mt-2 text-sm text-fg-secondary">
              In the project folder, copy the template, then paste each key:
            </p>
            <Code>cp .env.example .env</Code>
            <Code>{envLines}</Code>
          </li>
          <li className="glass-flat rounded-xl p-4">
            <p className="font-medium text-fg">3. Restart the API</p>
            <p className="mt-2 text-sm text-fg-secondary">The API reads keys when it starts:</p>
            <Code>docker compose up -d --build api</Code>
            <p className="mt-2 text-sm text-fg-secondary">Run a lookup and the cards above update.</p>
          </li>
        </ol>
        <p className="mt-5 flex items-start gap-2 text-sm text-fg-secondary">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-brand-200" aria-hidden />
          Never commit <span className="font-mono">.env</span>, and never paste keys into chat, screenshots or
          this app.
        </p>
      </GlassCard>
    </div>
  )
}
