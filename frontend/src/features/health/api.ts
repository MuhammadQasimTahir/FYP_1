import { apiRequest, type Health, healthSchema } from '@/lib/api'

export function getHealth(signal?: AbortSignal): Promise<Health> {
  return apiRequest('/health', { signal, timeoutMs: 5_000, schema: healthSchema })
}
