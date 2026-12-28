import { CircleCheck, CircleX } from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { PreviewRow } from '@/lib/api'
import { IOC_TYPE_META } from '@/lib/domain'

const FIRST_ROWS = 100

/** Every row that was found, with its type or the reason it is rejected (Deliverable 4, Figure 23). */
export function PreviewTable({ rows }: { rows: PreviewRow[] }) {
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? rows : rows.slice(0, FIRST_ROWS)

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] table-fixed text-sm">
          <thead>
            <tr className="border-b border-glass-border text-left text-xs text-fg-muted">
              <th scope="col" className="w-14 px-3 py-3 font-medium">
                Row
              </th>
              <th scope="col" className="px-3 py-3 font-medium">
                Value as uploaded
              </th>
              <th scope="col" className="w-24 px-3 py-3 font-medium">
                Type
              </th>
              <th scope="col" className="px-3 py-3 font-medium">
                Normalized value
              </th>
              <th scope="col" className="px-3 py-3 font-medium">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.row} className="border-b border-glass-border/60 align-top">
                <td className="px-3 py-3 font-mono text-fg-muted">{r.row}</td>
                <td className="px-3 py-3 font-mono break-all text-fg-secondary">{r.raw || '—'}</td>
                <td className="px-3 py-3">
                  {r.ioc_type ? (
                    <Badge size="sm" variant="info">
                      {IOC_TYPE_META[r.ioc_type].label}
                    </Badge>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-3 py-3 font-mono break-all text-fg">{r.ioc ?? '—'}</td>
                <td className="px-3 py-3">
                  {r.ioc ? (
                    <span className="flex items-center gap-1.5 text-fg-secondary">
                      <CircleCheck className="size-4 shrink-0 text-brand-300" aria-hidden />
                      Valid
                    </span>
                  ) : (
                    <span className="flex items-start gap-1.5 text-fg">
                      <CircleX className="mt-0.5 size-4 shrink-0 text-fg-muted" aria-hidden />
                      <span>Rejected: {r.reason}</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visible.length < rows.length ? (
        <div className="flex items-center justify-between gap-3 px-3 pt-3 text-xs text-fg-muted">
          Showing {visible.length} of {rows.length} rows
          <Button size="sm" onClick={() => setShowAll(true)}>
            Show all
          </Button>
        </div>
      ) : null}
    </>
  )
}
