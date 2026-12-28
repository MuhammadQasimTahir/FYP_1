import { ChevronDown, ExternalLink, ScanSearch } from 'lucide-react'
import { useId, useState } from 'react'
import { useNavigate } from 'react-router'

import { DefangedIoc } from '@/components/DefangedIoc'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import type { OsintItem } from '@/lib/api'
import { IOC_TYPE_META } from '@/lib/domain'
import { formatDateTime, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

import { EntityText } from './EntityText'
import { ENTITY_META } from './labels'

/** One collected report. Opening it shows the full text and its indicators. */
export function FeedItem({ item }: { item: OsintItem }) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const detailId = useId()
  const names = item.entities.filter((e) => e.type !== 'indicator')

  return (
    <li className="border-b border-glass-border/60 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-glass"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
            <Badge size="sm" variant="outline">
              {item.source}
            </Badge>
            {formatRelative(item.published_at ?? item.collected_at)}
            {names.map((e) => (
              <Badge key={`${e.type}-${e.name}`} size="sm" className={ENTITY_META[e.type].mark}>
                {e.name}
              </Badge>
            ))}
          </span>
          <span className={cn('mt-1.5 block text-sm text-fg', open ? 'break-all' : 'truncate')}>
            <EntityText text={item.title} entities={item.entities} />
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn('mt-1 size-4 shrink-0 text-fg-muted transition-transform', open && 'rotate-180')}
        />
      </button>

      <div id={detailId} hidden={!open} className="space-y-4 px-4 pb-4">
        {open ? (
          <>
            <p className="glass-flat rounded-xl p-4 text-sm leading-6 break-words whitespace-pre-line text-fg-secondary">
              {item.body ? (
                <EntityText text={item.body} entities={item.entities} />
              ) : (
                'The full text is no longer stored.'
              )}
            </p>
            {item.entities.map((e) =>
              e.ioc_type ? (
                <div key={e.name} className="flex flex-wrap items-center gap-3">
                  <Badge size="sm" variant="info">
                    {IOC_TYPE_META[e.ioc_type].label}
                  </Badge>
                  <DefangedIoc ioc={e.name} type={e.ioc_type} className="max-w-full flex-1 text-sm" />
                  <Button
                    size="sm"
                    onClick={() => void navigate('/lookup', { state: { ioc: e.name } })}
                    aria-label={`Enrich ${e.name}`}
                  >
                    <ScanSearch />
                    Enrich
                  </Button>
                </div>
              ) : null,
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-fg-muted">
              <span>
                {item.published_at ? `Published ${formatDateTime(item.published_at)} · ` : ''}
                Collected {formatDateTime(item.collected_at)}
              </span>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <ExternalLink />
                Report on {item.source}
              </a>
            </div>
          </>
        ) : null}
      </div>
    </li>
  )
}
