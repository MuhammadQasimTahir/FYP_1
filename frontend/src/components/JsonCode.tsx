import { type ReactNode, useMemo } from 'react'

import { cn } from '@/lib/utils'

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g

/**
 * Pretty-printed, highlighted JSON. Built from text spans only, so provider
 * data can never inject markup.
 */
export function JsonCode({ value, className }: { value: unknown; className?: string }) {
  const nodes = useMemo(() => highlight(JSON.stringify(value, null, 2)), [value])
  return (
    <pre
      tabIndex={0}
      aria-label="JSON"
      className={cn(
        'overflow-auto rounded-xl border border-glass-border bg-ink-950/70 p-4 font-mono text-[12.5px] leading-relaxed text-fg-muted',
        className,
      )}
    >
      <code>{nodes}</code>
    </pre>
  )
}

function highlight(json: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const match of json.matchAll(TOKEN)) {
    const index = match.index
    if (index > last) out.push(json.slice(last, index))
    const [whole, str, colon, literal, num] = match
    if (str !== undefined && colon !== undefined) {
      out.push(
        <span key={index} className="text-brand-200">
          {str}
        </span>,
        colon,
      )
    } else if (str !== undefined) {
      out.push(
        <span key={index} className="text-brand-300">
          {str}
        </span>,
      )
    } else if (literal !== undefined) {
      out.push(
        <span key={index} className="text-fg-muted italic">
          {literal}
        </span>,
      )
    } else if (num !== undefined) {
      out.push(
        <span key={index} className="text-white">
          {num}
        </span>,
      )
    } else {
      out.push(whole)
    }
    last = index + whole.length
  }
  if (last < json.length) out.push(json.slice(last))
  return out
}
