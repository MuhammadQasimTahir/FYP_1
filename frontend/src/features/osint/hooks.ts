import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { type FeedFilter, getItems, getSources, postCollect } from './api'

const RUNNING_POLL_MS = 1500
const IDLE_POLL_MS = 30_000

const osintKeys = {
  sources: ['osint', 'sources'] as const,
  items: ['osint', 'items'] as const,
}

/** The sources and their last run. When a run ends, the feed is fetched again. */
export function useSourcesQuery() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: osintKeys.sources,
    queryFn: ({ signal }) => getSources(signal),
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.some((s) => s.running) ? RUNNING_POLL_MS : IDLE_POLL_MS),
  })
  const total = query.data?.reduce((sum, s) => sum + s.item_count, 0)
  useEffect(() => {
    if (total !== undefined) void queryClient.invalidateQueries({ queryKey: osintKeys.items })
  }, [total, queryClient])
  return query
}

export function useCollectMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: postCollect,
    onSuccess: (sources) => queryClient.setQueryData(osintKeys.sources, sources),
  })
}

export function useItemsQuery(filter: FeedFilter) {
  return useInfiniteQuery({
    queryKey: [...osintKeys.items, filter],
    queryFn: ({ pageParam, signal }) => getItems(filter, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next,
  })
}
