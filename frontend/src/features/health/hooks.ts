import { useQuery } from '@tanstack/react-query'

import type { StatusTone } from '@/components/glass/StatusDot'

import { getHealth } from './api'

export const HEALTH_POLL_MS = 15_000

/** Polls GET /health every 15 s while the tab is visible. */
export function useHealthQuery() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => getHealth(signal),
    refetchInterval: HEALTH_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: false,
  })
}

export interface ApiStatus {
  tone: StatusTone
  label: string
  /** When the last check finished, or null before the first one. */
  checkedAt: Date | null
}

export function useApiStatus(): ApiStatus {
  const { data, isPending, isError, dataUpdatedAt, errorUpdatedAt } = useHealthQuery()
  const last = Math.max(dataUpdatedAt, errorUpdatedAt)
  const checkedAt = last > 0 ? new Date(last) : null
  if (isPending) return { tone: 'checking', label: 'Checking', checkedAt }
  if (isError || data.status !== 'ok') return { tone: 'offline', label: 'API offline', checkedAt }
  return { tone: 'online', label: 'API online', checkedAt }
}
