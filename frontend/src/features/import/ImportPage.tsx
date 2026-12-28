import { ArrowRight, FileSearch, FileUp, SearchX, TriangleAlert } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { EmptyState } from '@/components/feedback/EmptyState'
import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { type ImportMethod, normalizeError } from '@/lib/api'
import { formatNumber, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { ImportInput } from './api'
import { useBatchesQuery, useImportMutation, usePreviewMutation } from './hooks'
import { METHOD_LABELS, plural, STATE_LABELS } from './labels'
import { PreviewTable } from './PreviewTable'
import { MAX_FILE_BYTES, readTextFile } from './read-file'

const METHODS: Record<ImportMethod, { tab: string; accept: string; help: string }> = {
  csv: {
    tab: 'Upload CSV',
    accept: '.csv,.tsv,.txt,text/csv',
    help: 'The indicators are read from the column named "ioc" or "indicator". If there is none, the column with the most indicators is used.',
  },
  text: {
    tab: 'Paste text',
    accept: '',
    help: 'Paste an email, an article or a log. Defanged indicators such as evil[.]com are found too.',
  },
  stix: {
    tab: 'Import STIX 2.1',
    accept: '.json,.stix,application/json',
    help: 'The indicator objects in a STIX 2.1 bundle are read.',
  },
}

interface Source {
  input: ImportInput
  name: string
}

/** CSV, text and STIX import: choose, check the preview, then confirm (Deliverable 4, UC-06). */
export default function ImportPage() {
  const [method, setMethod] = useState<ImportMethod>('csv')
  const [text, setText] = useState('')
  const [source, setSource] = useState<Source | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const preview = usePreviewMutation()
  const start = useImportMutation()
  const navigate = useNavigate()
  const textId = useId()

  const clear = () => {
    setSource(null)
    setFileError(null)
    preview.reset()
    start.reset()
  }

  const check = (next: Source) => {
    clear()
    setSource(next)
    preview.mutate(next.input)
  }

  const checkFile = async (file: File) => {
    clear()
    if (file.size > MAX_FILE_BYTES) {
      setFileError(`${file.name} is larger than 2 MB. Split it into smaller files.`)
      return
    }
    try {
      check({ input: { method, content: await readTextFile(file) }, name: file.name })
    } catch {
      setFileError(`${file.name} could not be read.`)
    }
  }

  const confirm = () => {
    if (!source) return
    start.mutate(source.input, { onSuccess: (batch) => void navigate(`/import/${batch.batch_id}`) })
  }

  const error = fileError ?? errorText(preview.error) ?? errorText(start.error)
  const result = preview.data
  const { accept, help } = METHODS[method]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bulk Import"
        description="Every row is checked and shown to you before anything is saved or sent to a threat intelligence source."
        actions={
          <div role="group" aria-label="Import from" className="flex flex-wrap gap-1.5">
            {(Object.keys(METHODS) as ImportMethod[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === method}
                onClick={() => {
                  clear()
                  setMethod(key)
                }}
                className={cn(
                  'h-9 rounded-xl border px-3 text-sm transition-colors',
                  key === method
                    ? 'border-glass-border-hover bg-glass-strong text-fg'
                    : 'border-glass-border text-fg-secondary hover:text-fg',
                )}
              >
                {METHODS[key].tab}
              </button>
            ))}
          </div>
        }
      />

      {error ? (
        <div role="alert" className="glass-flat flex items-start gap-2 rounded-2xl p-4 text-sm text-fg">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-brand-200" aria-hidden />
          <p>{error} Nothing was imported.</p>
        </div>
      ) : null}

      {result && source ? (
        result.valid_count === 0 && result.rows.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No indicators found"
            description={`Nothing in ${source.name} looks like an IP, domain, URL, hash or email address. Nothing was imported.`}
          >
            <Button onClick={clear}>Try something else</Button>
          </EmptyState>
        ) : (
          <GlassCard padding="none">
            <div className="flex flex-wrap items-center gap-3 border-b border-glass-border p-4">
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-semibold text-fg">{source.name}</h2>
                <p className="text-xs text-fg-muted">
                  {plural(result.rows.length, 'row')}
                  {result.column ? ` · indicator column: ${result.column}` : ''}
                </p>
              </div>
              <Badge variant="info">{result.valid_count} valid</Badge>
              <Badge variant="outline">{result.rejected_count} rejected</Badge>
              <Button onClick={clear}>Cancel</Button>
              <Button
                variant="primary"
                onClick={confirm}
                disabled={result.valid_count === 0 || start.isPending || start.isSuccess}
              >
                Enrich {plural(result.valid_count, 'indicator')}
                <ArrowRight />
              </Button>
            </div>
            <div className="p-2 sm:p-3">
              <PreviewTable key={preview.submittedAt} rows={result.rows} />
            </div>
          </GlassCard>
        )
      ) : (
        <GlassCard>
          {method === 'text' ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (text.trim()) check({ input: { method, content: text }, name: 'Pasted text' })
              }}
            >
              <label htmlFor={textId} className="text-sm font-medium text-fg">
                Text to search
              </label>
              <textarea
                id={textId}
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={MAX_FILE_BYTES}
                rows={10}
                spellCheck={false}
                className="glass-flat block w-full resize-y rounded-xl p-3 font-mono text-sm text-fg outline-none focus-visible:border-glass-border-hover focus-visible:shadow-glow"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-fg-muted">{help}</p>
                <Button type="submit" variant="primary" disabled={!text.trim() || preview.isPending}>
                  <FileSearch />
                  {preview.isPending ? 'Checking' : 'Find indicators'}
                </Button>
              </div>
            </form>
          ) : (
            <DropZone key={method} accept={accept} help={help} busy={preview.isPending} onFile={checkFile} />
          )}
        </GlassCard>
      )}

      {result ? null : <RecentImports />}
    </div>
  )
}

function errorText(error: unknown): string | null {
  if (!error) return null
  const { message, fieldMessages } = normalizeError(error)
  const text = fieldMessages[0] ?? message
  return text.charAt(0).toUpperCase() + text.slice(1) + (text.endsWith('.') ? '' : '.')
}

interface DropZoneProps {
  accept: string
  help: ReactNode
  busy: boolean
  onFile: (file: File) => Promise<void>
}

function DropZone({ accept, help, busy, onFile }: DropZoneProps) {
  const [over, setOver] = useState(false)
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const file = e.dataTransfer.files[0]
        if (file && !busy) void onFile(file)
      }}
      className={cn(
        'flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed p-10 text-center transition-colors focus-within:border-glass-border-hover hover:border-glass-border-hover',
        over ? 'border-glass-border-hover bg-glass' : 'border-glass-border',
      )}
    >
      <FileUp className="size-6 text-brand-300" aria-hidden />
      <span className="font-medium text-fg">
        {busy ? 'Checking the file' : 'Choose a file, or drop it here'}
      </span>
      <span className="max-w-lg text-sm text-fg-secondary">{help}</span>
      <span className="text-xs text-fg-muted">Up to 2 MB and 1,000 rows</span>
      <input
        type="file"
        accept={accept}
        disabled={busy}
        className="sr-only"
        aria-label="File to import"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // so that choosing the same file again also counts as a change
          if (file) void onFile(file)
        }}
      />
    </label>
  )
}

function RecentImports() {
  const { data } = useBatchesQuery()
  if (!data?.length) return null
  return (
    <GlassCard>
      <h2 className="text-sm font-semibold tracking-wide text-fg-secondary">Recent imports</h2>
      <ul className="mt-3 divide-y divide-glass-border/60">
        {data.map((b) => (
          <li key={b.batch_id}>
            <Link
              to={`/import/${b.batch_id}`}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm text-fg-secondary hover:text-fg"
            >
              <span className="w-12 font-medium text-fg">{METHOD_LABELS[b.method]}</span>
              <span className="flex-1">
                {formatNumber(b.finished_count)} of {plural(b.valid_count, 'indicator')} finished
              </span>
              <Badge size="sm" variant="outline">
                {STATE_LABELS[b.state]}
              </Badge>
              <time dateTime={b.submitted_at} className="w-28 text-right text-xs text-fg-muted">
                {formatRelative(b.submitted_at)}
              </time>
            </Link>
          </li>
        ))}
      </ul>
    </GlassCard>
  )
}
