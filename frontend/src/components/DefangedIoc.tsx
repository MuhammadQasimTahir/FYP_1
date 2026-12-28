import { Copy } from 'lucide-react'
import { toast } from 'sonner'

import { Tooltip } from '@/components/ui/tooltip'
import type { IocType } from '@/lib/api'
import { copyText } from '@/lib/clipboard'
import { defang } from '@/lib/format'
import { cn } from '@/lib/utils'

const NETWORK_TYPES: readonly IocType[] = ['url', 'domain', 'ipv4', 'ipv6', 'email']

/**
 * An indicator as it should appear in lists: network indicators defanged so they
 * cannot be clicked or auto-linked, with a button that copies the original.
 */
export function DefangedIoc({ ioc, type, className }: { ioc: string; type: IocType; className?: string }) {
  const shown = NETWORK_TYPES.includes(type) ? defang(ioc) : ioc
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5', className)}>
      <span className="min-w-0 truncate font-mono text-fg" title={shown}>
        {shown}
      </span>
      <Tooltip content="Copy original">
        <button
          type="button"
          aria-label={`Copy ${ioc}`}
          onClick={(e) => {
            e.stopPropagation()
            copyText(ioc).then(
              () => toast.success('Copied indicator'),
              () => toast.error('Could not copy'),
            )
          }}
          className="shrink-0 rounded-md p-1 text-fg-muted transition-colors hover:bg-glass hover:text-fg"
        >
          <Copy className="size-3.5" />
        </button>
      </Tooltip>
    </span>
  )
}
