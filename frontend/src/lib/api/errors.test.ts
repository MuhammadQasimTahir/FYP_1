import { describe, expect, it } from 'vitest'

import { ApiError, normalizeError } from './errors'

describe('normalizeError', () => {
  it('shows the backend message for a 422 with a string detail (private IP)', () => {
    const error = ApiError.fromResponse(422, { detail: '192.168.1.10 is a private or reserved address' })
    expect(normalizeError(error)).toMatchObject({
      title: 'Check the indicator',
      fieldMessages: ['192.168.1.10 is a private or reserved address'],
      retryable: false,
    })
  })

  it('rewrites FastAPI list-style 422 messages for people', () => {
    const error = ApiError.fromResponse(422, {
      detail: [
        { loc: ['body', 'ioc'], msg: 'String should have at least 1 character', type: 'string_too_short' },
      ],
    })
    expect(normalizeError(error).fieldMessages).toEqual(['Enter an indicator to look up.'])
  })

  it('maps 404 to not found and capitalises the detail', () => {
    const f = normalizeError(ApiError.fromResponse(404, { detail: 'no lookup with that id' }))
    expect(f).toMatchObject({ title: 'Not found', message: 'No lookup with that id.', retryable: false })
  })

  it('treats 429 and 5xx as retryable', () => {
    expect(normalizeError(ApiError.fromResponse(429, undefined)).retryable).toBe(true)
    const server = normalizeError(ApiError.fromResponse(503, undefined))
    expect(server).toMatchObject({ title: 'The API hit an error', retryable: true })
    expect(server.message).toContain('HTTP 503')
  })

  it.each([
    ['network', 'Cannot reach the ThreatLens API'],
    ['timeout', 'This is taking too long'],
    ['aborted', 'Lookup cancelled'],
    ['invalid-response', 'Unexpected response'],
  ] as const)('gives %s errors a friendly title', (kind, title) => {
    const f = normalizeError(new ApiError(kind, 'x'))
    expect(f.title).toBe(title)
    expect(f.retryable).toBe(true)
  })

  it('handles errors that are not ApiError', () => {
    expect(normalizeError(new Error('boom'))).toMatchObject({ kind: 'unknown', message: 'boom' })
    expect(normalizeError('weird')).toMatchObject({ kind: 'unknown', title: 'Something went wrong' })
  })

  it('ignores an error body it does not recognise', () => {
    const f = normalizeError(ApiError.fromResponse(400, '<html>bad</html>'))
    expect(f).toMatchObject({ title: 'Request failed (HTTP 400)', message: 'The API refused the request.' })
  })
})
