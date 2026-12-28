import type { OsintEntity } from '@/lib/api'
import { defang } from '@/lib/format'
import { cn } from '@/lib/utils'

import { ENTITY_META } from './labels'
import { splitByEntity } from './split-by-entity'

/**
 * A text with its entities highlighted. The whole text is defanged, so that an address in it
 * cannot be opened or auto-linked by mistake.
 */
export function EntityText({ text, entities }: { text: string; entities: OsintEntity[] }) {
  return splitByEntity(text, entities).map((part, i) =>
    part.entity ? (
      <mark
        key={i}
        title={ENTITY_META[part.entity.type].label}
        className={cn('rounded px-0.5', ENTITY_META[part.entity.type].mark)}
      >
        {defangAll(part.text)}
      </mark>
    ) : (
      <span key={i}>{defangAll(part.text)}</span>
    ),
  )
}

function defangAll(text: string): string {
  // Only dots between two characters: the one that ends a sentence stays.
  return text.replace(/\S+/g, (word) => (/\w\.\w/.test(word) ? defang(word) : word))
}
