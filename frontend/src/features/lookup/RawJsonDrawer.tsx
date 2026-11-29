import { Copy } from 'lucide-react'
import { toast } from 'sonner'

import { JsonCode } from '@/components/JsonCode'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import type { LookupResponse } from '@/lib/api'
import { copyText } from '@/lib/clipboard'

interface RawJsonDrawerProps {
  result: LookupResponse
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** The exact JSON the API returned, highlighted. */
export function RawJsonDrawer({ result, open, onOpenChange }: RawJsonDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="gap-4 p-5 sm:p-6">
        <div className="pr-10">
          <SheetTitle className="text-lg font-semibold text-fg">Raw JSON</SheetTitle>
          <SheetDescription className="text-sm text-fg-secondary">
            The response from <span className="font-mono">POST /api/v1/lookup</span> for lookup #{result.id}.
          </SheetDescription>
        </div>
        <Button
          size="sm"
          className="self-start"
          onClick={() => {
            copyText(JSON.stringify(result, null, 2)).then(
              () => toast.success('Copied JSON'),
              () => toast.error('Could not copy'),
            )
          }}
        >
          <Copy />
          Copy
        </Button>
        <JsonCode value={result} className="min-h-0 flex-1" />
      </SheetContent>
    </Sheet>
  )
}
