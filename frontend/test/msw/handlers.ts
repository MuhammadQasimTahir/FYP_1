import { http, HttpResponse } from 'msw'

import { allSkipped, maliciousPartial, privateIpError, reportedOnly } from '../fixtures'

export const API = 'http://localhost:3000'

/**
 * Default mock API: private IPs get the backend's 422, "example.com" gets the
 * no-keys answer, the reported IP is in the OSINT feed, anything else gets the malicious partial result.
 */
export const handlers = [
  http.get(`${API}/health`, () => HttpResponse.json({ status: 'ok' })),
  http.post(`${API}/api/v1/lookup`, async ({ request }) => {
    const { ioc } = (await request.json()) as { ioc: string }
    if (/^(10|127|192\.168)\./.test(ioc)) return HttpResponse.json(privateIpError, { status: 422 })
    if (ioc === 'example.com') return HttpResponse.json(allSkipped)
    if (ioc === reportedOnly.ioc) return HttpResponse.json(reportedOnly)
    return HttpResponse.json(maliciousPartial)
  }),
  http.get(`${API}/api/v1/lookups/:id`, ({ params }) =>
    params.id === String(maliciousPartial.id)
      ? HttpResponse.json(maliciousPartial)
      : HttpResponse.json({ detail: 'no lookup with that id' }, { status: 404 }),
  ),
]
