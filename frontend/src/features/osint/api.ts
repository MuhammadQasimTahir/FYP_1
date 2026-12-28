import {
  apiRequest,
  type EntityType,
  type OsintPageData,
  osintPageSchema,
  type OsintSource,
  osintSourceListSchema,
} from '@/lib/api'

export interface FeedFilter {
  sourceId: number | null
  entityType: EntityType | null
}

export function getSources(signal?: AbortSignal): Promise<OsintSource[]> {
  return apiRequest('/api/v1/osint/sources', { signal, schema: osintSourceListSchema })
}

export function postCollect(): Promise<OsintSource[]> {
  return apiRequest('/api/v1/osint/collect', { method: 'POST', schema: osintSourceListSchema })
}

export function getItems(
  filter: FeedFilter,
  after: string | null,
  signal?: AbortSignal,
): Promise<OsintPageData> {
  const params = new URLSearchParams()
  if (filter.sourceId !== null) params.set('source_id', String(filter.sourceId))
  if (filter.entityType !== null) params.set('entity_type', filter.entityType)
  if (after !== null) params.set('after', after)
  const query = params.toString()
  return apiRequest(`/api/v1/osint/items${query ? `?${query}` : ''}`, { signal, schema: osintPageSchema })
}
