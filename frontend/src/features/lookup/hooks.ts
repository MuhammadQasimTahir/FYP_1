import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { historyEntryFromResult, useHistoryStore } from '@/features/history/store'
import type { LookupResponse } from '@/lib/api'

import { getLookup, postLookup } from './api'

export const lookupKeys = {
  all: ['lookups'] as const,
  detail: (id: number) => ['lookups', id] as const,
}

export interface LookupVariables {
  ioc: string
  signal?: AbortSignal
}

export interface TimedLookup {
  result: LookupResponse
  /** Measured in the browser, from request sent to response parsed. */
  durationMs: number
}

/** POST a lookup. On success the result is cached by id and saved to local history. */
export function useLookupMutation() {
  const queryClient = useQueryClient()
  const addToHistory = useHistoryStore((s) => s.add)

  return useMutation({
    mutationKey: ['lookup'],
    mutationFn: async ({ ioc, signal }: LookupVariables): Promise<TimedLookup> => {
      const started = performance.now()
      const result = await postLookup(ioc, signal)
      return { result, durationMs: performance.now() - started }
    },
    onSuccess: ({ result, durationMs }) => {
      queryClient.setQueryData(lookupKeys.detail(result.id), result)
      addToHistory(historyEntryFromResult(result, durationMs))
    },
  })
}

/** GET a stored lookup. Stored lookups never change, so they never go stale. */
export function useLookupQuery(id: number | undefined) {
  return useQuery({
    queryKey: lookupKeys.detail(id ?? -1),
    queryFn: ({ signal }) => {
      if (id === undefined) throw new Error('No lookup id')
      return getLookup(id, signal)
    },
    enabled: id !== undefined,
    staleTime: Infinity,
  })
}
