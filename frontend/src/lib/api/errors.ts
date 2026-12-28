import { errorBodySchema } from './schemas'

export type ApiErrorKind = 'network' | 'timeout' | 'aborted' | 'http' | 'invalid-response'

/** Every failure from the API client is one of these, so callers handle one type. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | undefined
  /** Messages the backend sent in `detail`, in order. */
  readonly details: string[]

  constructor(
    kind: ApiErrorKind,
    message: string,
    options: { status?: number; details?: string[]; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause })
    this.name = 'ApiError'
    this.kind = kind
    this.status = options.status
    this.details = options.details ?? []
  }

  static fromResponse(status: number, body: unknown): ApiError {
    const parsed = errorBodySchema.safeParse(body)
    let details: string[] = []
    if (parsed.success) {
      const { detail } = parsed.data
      details = typeof detail === 'string' ? [detail] : detail.map((d) => d.msg)
    }
    return new ApiError('http', `HTTP ${status}`, { status, details })
  }
}

export interface FriendlyError {
  kind: ApiErrorKind | 'unknown'
  status?: number
  title: string
  message: string
  /** Backend messages that belong next to the input field (422). */
  fieldMessages: string[]
  /** Whether trying again could help. */
  retryable: boolean
}

// FastAPI's built-in messages, rewritten for people.
const FIELD_COPY: Record<string, string> = {
  'Field required': 'Enter an indicator to look up.',
  'String should have at least 1 character': 'Enter an indicator to look up.',
  'String should have at most 2048 characters':
    'That is too long. An indicator can be at most 2,048 characters.',
}

/** Turn any error into a title and message a person can act on. The one place this mapping lives. */
export function normalizeError(error: unknown): FriendlyError {
  if (!(error instanceof ApiError)) {
    return {
      kind: 'unknown',
      title: 'Something went wrong',
      message: error instanceof Error ? error.message : 'An unexpected error happened.',
      fieldMessages: [],
      retryable: true,
    }
  }

  const base = { kind: error.kind, status: error.status, fieldMessages: [] as string[] }
  switch (error.kind) {
    case 'aborted':
      return {
        ...base,
        title: 'Lookup cancelled',
        message: 'You stopped this lookup before it finished.',
        retryable: true,
      }
    case 'timeout':
      return {
        ...base,
        title: 'This is taking too long',
        message:
          'The API did not answer within 30 seconds. A threat intelligence source may be slow right now. Try again.',
        retryable: true,
      }
    case 'network':
      return {
        ...base,
        title: 'Cannot reach the ThreatLens API',
        message: 'Check that the backend is running (docker compose up) and try again.',
        retryable: true,
      }
    case 'invalid-response':
      return {
        ...base,
        title: 'Unexpected response',
        message:
          'The API answered, but not in the format this app expects. The frontend and backend may be out of date with each other.',
        retryable: true,
      }
    case 'http':
      break
  }

  const status = error.status ?? 0
  const details = error.details.map((d) => FIELD_COPY[d] ?? d)
  if (status === 422) {
    return {
      ...base,
      title: 'Check the indicator',
      message: details[0] ?? 'The API could not accept that input.',
      fieldMessages: details.length > 0 ? details : ['The API could not accept that input.'],
      retryable: false,
    }
  }
  if (status === 409) {
    return {
      ...base,
      title: 'Not possible right now',
      message: details[0] ? `${capitalise(details[0])}.` : 'The API could not do that right now.',
      retryable: false,
    }
  }
  if (status === 404) {
    return {
      ...base,
      title: 'Not found',
      message: details[0] ? `${capitalise(details[0])}.` : 'There is nothing at this address.',
      retryable: false,
    }
  }
  if (status === 429) {
    return { ...base, title: 'Too many requests', message: 'Wait a minute, then try again.', retryable: true }
  }
  if (status >= 500) {
    return {
      ...base,
      title: 'The API hit an error',
      message: `Something went wrong on the server (HTTP ${status}). Try again in a moment.`,
      retryable: true,
    }
  }
  return {
    ...base,
    title: `Request failed (HTTP ${status})`,
    message: details[0] ?? 'The API refused the request.',
    retryable: false,
  }
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
