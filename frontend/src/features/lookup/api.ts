import { apiRequest, type LookupResponse, lookupResponseSchema } from '@/lib/api'

/** The backend asks every provider at once and gives the slowest, OTX, 25 s in total. Give up on the client after 30 s. */
export const LOOKUP_TIMEOUT_MS = 30_000

export function postLookup(ioc: string, signal?: AbortSignal): Promise<LookupResponse> {
  return apiRequest('/api/v1/lookup', {
    method: 'POST',
    body: { ioc },
    signal,
    timeoutMs: LOOKUP_TIMEOUT_MS,
    schema: lookupResponseSchema,
  })
}

export function getLookup(id: number, signal?: AbortSignal): Promise<LookupResponse> {
  return apiRequest(`/api/v1/lookups/${encodeURIComponent(String(id))}`, {
    signal,
    schema: lookupResponseSchema,
  })
}
