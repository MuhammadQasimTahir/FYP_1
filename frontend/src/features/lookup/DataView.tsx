import { Fragment } from 'react'

import { formatKey, formatScalar } from '@/lib/format'
import { cn } from '@/lib/utils'

const MAX_DEPTH = 4

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isScalar(value: unknown): boolean {
  return value === null || ['string', 'number', 'boolean', 'undefined'].includes(typeof value)
}

/**
 * Renders a provider's free-form `data` as key/value rows. Keys differ per provider
 * and values can be nested objects or lists, so nothing here knows a provider by name.
 * Everything is rendered as text.
 */
export function DataView({ data, depth = 0 }: { data: Record<string, unknown>; depth?: number }) {
  const entries = Object.entries(data)
  if (entries.length === 0) return <p className="text-sm text-fg-muted">No details.</p>
  return (
    <dl
      className={
        depth === 0
          ? 'grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(6rem,38%)_minmax(0,1fr)]'
          : 'grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm [&>dd]:text-right'
      }
    >
      {entries.map(([key, value]) => (
        <Fragment key={key}>
          <dt className="text-fg-muted sm:pt-px">{formatKey(key)}</dt>
          {/* A list of objects, such as scanned pages, needs the full width of the card. */}
          <dd
            className={cn('min-w-0 text-fg', Array.isArray(value) && value.some(isRecord) && 'col-span-full')}
          >
            <Value value={value} depth={depth} name={key} />
          </dd>
        </Fragment>
      ))}
    </dl>
  )
}

function Value({ value, depth, name = '' }: { value: unknown; depth: number; name?: string }) {
  if (Array.isArray(value)) {
    const items: unknown[] = value
    if (items.length === 0) return <span className="text-fg-muted">None</span>
    if (items.every(isScalar)) {
      return (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((item, i) => (
            <li
              key={i}
              className="max-w-full rounded-md border border-glass-border bg-glass px-2 py-0.5 font-mono text-xs break-all text-fg-secondary"
            >
              {formatScalar(item, name)}
            </li>
          ))}
        </ul>
      )
    }
    return (
      <ul className="space-y-2">
        {items.map((item, i) => (
          <li key={i}>
            <Value value={item} depth={depth + 1} />
          </li>
        ))}
      </ul>
    )
  }
  if (isRecord(value)) {
    if (depth >= MAX_DEPTH)
      return <span className="font-mono text-xs break-all">{JSON.stringify(value)}</span>
    return (
      <div className="glass-flat rounded-lg p-3">
        <DataView data={value} depth={depth + 1} />
      </div>
    )
  }
  const text = formatScalar(value, name)
  return (
    <span
      className={
        typeof value === 'number' ? 'font-mono tabular-nums' : 'break-words [overflow-wrap:anywhere]'
      }
    >
      {text}
    </span>
  )
}
