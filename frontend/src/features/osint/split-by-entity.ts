import type { OsintEntity } from '@/lib/api'

interface Part {
  text: string
  entity?: OsintEntity
}

/** Cuts a text into parts, each with the entity it names, if any. */
export function splitByEntity(text: string, entities: OsintEntity[]): Part[] {
  const byName = new Map(entities.map((e) => [e.name.toLowerCase(), e]))
  if (byName.size === 0) return [{ text }]
  // The longest name first, so that a URL wins from a shorter name inside it.
  const names = [...byName.keys()].sort((a, b) => b.length - a.length)
  const pattern = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return text
    .split(new RegExp(`(${pattern})`, 'gi'))
    .filter((part) => part !== '')
    .map((part) => ({ text: part, entity: byName.get(part.toLowerCase()) }))
}
