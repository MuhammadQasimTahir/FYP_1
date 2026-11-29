import type { ZodMiniType } from 'zod/mini'

import { ApiError } from './errors'

/** Empty means same origin: the Vite proxy in development, nginx in Docker. */
const API_BASE = import.meta.env.VITE_API_BASE ?? ''
export const DEFAULT_TIMEOUT_MS = 30_000

export interface OutgoingRequest {
  path: string
  method: string
  headers: Headers
}

/** Runs before every request. Login (NFR-09) will register one that adds the auth header. */
export type RequestInterceptor = (request: OutgoingRequest) => void | Promise<void>

const interceptors: RequestInterceptor[] = []

/** Register a request interceptor. Returns a function that removes it. */
export function addRequestInterceptor(interceptor: RequestInterceptor): () => void {
  interceptors.push(interceptor)
  return () => {
    const i = interceptors.indexOf(interceptor)
    if (i >= 0) interceptors.splice(i, 1)
  }
}

export interface RequestOptions<T> {
  method?: 'GET' | 'POST'
  body?: unknown
  signal?: AbortSignal
  timeoutMs?: number
  /** Every response is checked against this before it reaches the UI. */
  schema: ZodMiniType<T>
}

/**
 * Typed fetch wrapper. Throws ApiError for network failures, timeouts,
 * cancellation, non-2xx responses and responses that fail the schema.
 */
export async function apiRequest<T>(path: string, options: RequestOptions<T>): Promise<T> {
  const { method = 'GET', body, signal, timeoutMs = DEFAULT_TIMEOUT_MS, schema } = options
  const controller = new AbortController()
  // An object, so the timer callback's change is visible after the await below.
  const state = { timedOut: false }
  const timer = setTimeout(() => {
    state.timedOut = true
    controller.abort()
  }, timeoutMs)
  const forwardAbort = () => {
    controller.abort()
  }
  if (signal?.aborted) controller.abort()
  signal?.addEventListener('abort', forwardAbort, { once: true })

  const headers = new Headers({ Accept: 'application/json' })
  if (body !== undefined) headers.set('Content-Type', 'application/json')

  try {
    for (const interceptor of interceptors) await interceptor({ path, method, headers })

    let response: Response
    let text: string
    try {
      response = await fetch(API_BASE + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      })
      text = await response.text()
    } catch (cause) {
      if (state.timedOut) throw new ApiError('timeout', `No answer within ${timeoutMs} ms`, { cause })
      if (signal?.aborted) throw new ApiError('aborted', 'Request cancelled', { cause })
      throw new ApiError('network', 'Network request failed', { cause })
    }

    const json = parseJson(text)
    if (!response.ok) throw ApiError.fromResponse(response.status, json)

    const parsed = schema.safeParse(json)
    if (!parsed.success) {
      if (import.meta.env.DEV)
        console.error(`Unexpected response from ${method} ${path}`, parsed.error.issues, json)
      throw new ApiError('invalid-response', 'Response did not match the expected shape', {
        status: response.status,
        cause: parsed.error,
      })
    }
    return parsed.data
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }
}

function parseJson(text: string): unknown {
  if (!text) return undefined
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}
