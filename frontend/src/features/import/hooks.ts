import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { continueBatch, getBatch, getBatches, postImport, postPreview } from './api'

const POLL_MS = 2000

const batchKeys = {
  list: ['batches'] as const,
  detail: (id: string) => ['batches', id] as const,
}

export function usePreviewMutation() {
  return useMutation({ mutationFn: postPreview })
}

export function useImportMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: postImport,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: batchKeys.list, exact: true }),
  })
}

export function useBatchesQuery() {
  return useQuery({ queryKey: batchKeys.list, queryFn: ({ signal }) => getBatches(signal), staleTime: 0 })
}

/** One import. While it is running, it is fetched again every 2 seconds. */
export function useBatchQuery(id: string) {
  return useQuery({
    queryKey: batchKeys.detail(id),
    queryFn: ({ signal }) => getBatch(id, signal),
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.state === 'running' ? POLL_MS : false),
  })
}

export function useContinueMutation(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => continueBatch(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: batchKeys.detail(id) }),
  })
}
