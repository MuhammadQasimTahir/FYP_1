import type { BatchSummary, ImportMethod } from '@/lib/api'
import { formatNumber } from '@/lib/format'

export const METHOD_LABELS: Record<ImportMethod, string> = { csv: 'CSV', text: 'Text', stix: 'STIX' }

export const STATE_LABELS: Record<BatchSummary['state'], string> = {
  running: 'Running',
  done: 'Done',
  stopped: 'Stopped',
}

/** "1 indicator", "1,000 indicators". */
export function plural(n: number, noun: string): string {
  return `${formatNumber(n)} ${noun}${n === 1 ? '' : 's'}`
}
