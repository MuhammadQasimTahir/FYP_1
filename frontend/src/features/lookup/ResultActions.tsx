import { Braces, Copy, Download, Link2, RefreshCw, Terminal } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { Button, buttonVariants } from '@/components/ui/button'
import type { LookupResponse } from '@/lib/api'
import { copyText, downloadText } from '@/lib/clipboard'

import { RawJsonDrawer } from './RawJsonDrawer'
import { toCurl } from './result-utils'

interface ResultActionsProps {
  result: LookupResponse
  onRerun?: () => void
  rerunning?: boolean
  showPermalink?: boolean
}

export function ResultActions({ result, onRerun, rerunning, showPermalink = true }: ResultActionsProps) {
  const [rawOpen, setRawOpen] = useState(false)

  const copy = (text: string, label: string) => {
    copyText(text).then(
      () => toast.success(label),
      () => toast.error('Could not copy to the clipboard'),
    )
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => copy(JSON.stringify(result, null, 2), 'Copied JSON')}>
        <Copy />
        Copy JSON
      </Button>
      <Button
        size="sm"
        onClick={() => copy(toCurl(result.ioc, window.location.origin), 'Copied curl command')}
      >
        <Terminal />
        Copy as curl
      </Button>
      <Button
        size="sm"
        onClick={() => {
          downloadText(`threatlens-lookup-${result.id}.json`, JSON.stringify(result, null, 2))
        }}
      >
        <Download />
        Download
      </Button>
      <Button size="sm" onClick={() => setRawOpen(true)}>
        <Braces />
        Raw JSON
      </Button>
      {showPermalink ? (
        <Link to={`/lookups/${result.id}`} className={buttonVariants({ size: 'sm' })}>
          <Link2 />
          Permalink
        </Link>
      ) : null}
      {onRerun ? (
        <Button size="sm" variant="ghost" onClick={onRerun} disabled={rerunning}>
          <RefreshCw className={rerunning ? 'motion-safe:animate-spin' : undefined} />
          Run again
        </Button>
      ) : null}
      <RawJsonDrawer result={result} open={rawOpen} onOpenChange={setRawOpen} />
    </div>
  )
}
