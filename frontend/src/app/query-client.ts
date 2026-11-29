import { QueryClient } from '@tanstack/react-query'

import { ApiError } from '@/lib/api'

/** Retry only when the request never reached the server. Never retry a 4xx, a timeout or a cancel. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return error instanceof ApiError && error.kind === 'network' && failureCount < 2
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, refetchOnWindowFocus: false },
      mutations: { retry: shouldRetry },
    },
  })
}
