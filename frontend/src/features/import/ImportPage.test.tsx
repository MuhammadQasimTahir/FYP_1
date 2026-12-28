import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { BatchDetail, BatchSummary, ImportPreview } from '@/lib/api'

import { API } from '../../../test/msw/handlers'
import { server } from '../../../test/msw/server'
import { renderWithProviders } from '../../../test/render'
import BatchPage from './BatchPage'
import ImportPage from './ImportPage'
import { readTextFile } from './read-file'

const ID = '7b0c5a52-6a4e-4a57-9d5c-0a4f3a1f2b11'

const preview: ImportPreview = {
  method: 'csv',
  column: 'ioc',
  valid_count: 1,
  rejected_count: 1,
  rows: [
    { row: 1, raw: 'evil[.]example.com', ioc: 'evil.example.com', ioc_type: 'domain', reason: '' },
    { row: 2, raw: 'see attached', ioc: null, ioc_type: null, reason: 'not a recognised indicator' },
  ],
}

const summary: BatchSummary = {
  batch_id: ID,
  method: 'csv',
  submitted_at: '2026-12-28T10:00:00Z',
  valid_count: 2,
  rejected_count: 1,
  finished_count: 1,
  state: 'stopped',
}

const detail: BatchDetail = {
  ...summary,
  rows: [
    { row: 1, ioc: '8.8.8.8', ioc_type: 'ipv4', lookup_id: 5, verdict: 'clean', score: 0, waiting_for: [] },
    {
      row: 2,
      ioc: 'evil.example.com',
      ioc_type: 'domain',
      lookup_id: 6,
      verdict: 'suspicious',
      score: 20,
      waiting_for: ['virustotal'],
    },
  ],
}

function openImport() {
  const sent: { path: string; body: unknown }[] = []
  server.use(
    http.get(`${API}/api/v1/batches`, () => HttpResponse.json([])),
    http.post(`${API}/api/v1/import/preview`, async ({ request }) => {
      sent.push({ path: 'preview', body: await request.json() })
      return HttpResponse.json(preview)
    }),
    http.post(`${API}/api/v1/import`, async ({ request }) => {
      sent.push({ path: 'import', body: await request.json() })
      return HttpResponse.json(summary, { status: 201 })
    }),
  )
  renderWithProviders(<ImportPage />, { path: '/import', route: '/import' })
  return { sent, user: userEvent.setup() }
}

const csv = () => new File(['ioc\nevil[.]example.com\nsee attached\n'], 'alerts.csv', { type: 'text/csv' })

describe('Bulk Import', () => {
  it('shows valid and rejected rows, and imports only after the person confirms', async () => {
    const { sent, user } = openImport()
    await user.upload(screen.getByLabelText('File to import'), csv())

    expect(await screen.findByText('Rejected: not a recognised indicator')).toBeInTheDocument()
    expect(screen.getByText('evil.example.com')).toBeInTheDocument()
    expect(screen.getByText('2 rows · indicator column: ioc')).toBeInTheDocument()
    expect(sent.map((s) => s.path)).toEqual(['preview'])

    await user.click(screen.getByRole('button', { name: 'Enrich 1 indicator' }))
    await expect.poll(() => sent.map((s) => s.path)).toEqual(['preview', 'import'])
    expect(sent[1]?.body).toEqual({ method: 'csv', content: 'ioc\nevil[.]example.com\nsee attached\n' })
  })

  it('imports nothing when cancelled', async () => {
    const { sent, user } = openImport()
    await user.upload(screen.getByLabelText('File to import'), csv())
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(screen.getByLabelText('File to import')).toBeInTheDocument()
    expect(sent.map((s) => s.path)).toEqual(['preview'])
  })

  it('says why a file is refused', async () => {
    const { user } = openImport()
    server.use(
      http.post(`${API}/api/v1/import/preview`, () =>
        HttpResponse.json({ detail: 'this is not a valid STIX file: it is not JSON' }, { status: 422 }),
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Import STIX 2.1' }))
    await user.upload(
      screen.getByLabelText('File to import'),
      new File(['x'], 'x.json', { type: 'application/json' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This is not a valid STIX file: it is not JSON. Nothing was imported.',
    )
  })

  it('says so when a text has no indicators', async () => {
    const { user } = openImport()
    server.use(
      http.post(`${API}/api/v1/import/preview`, () =>
        HttpResponse.json({ method: 'text', column: null, valid_count: 0, rejected_count: 0, rows: [] }),
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Paste text' }))
    await user.type(screen.getByLabelText('Text to search'), 'hello')
    await user.click(screen.getByRole('button', { name: 'Find indicators' }))
    expect(await screen.findByText('No indicators found')).toBeInTheDocument()
  })
})

describe('Import results', () => {
  it('shows each verdict, what is still missing, and continues when asked', async () => {
    let continued = false
    server.use(
      http.get(`${API}/api/v1/batches/${ID}`, () => HttpResponse.json(detail)),
      http.post(`${API}/api/v1/batches/${ID}/enrich`, () => {
        continued = true
        return HttpResponse.json({ ...summary, state: 'running' }, { status: 202 })
      }),
    )
    renderWithProviders(<BatchPage />, { path: '/import/:id', route: `/import/${ID}` })

    expect(await screen.findByText('1 of 2 indicators finished')).toBeInTheDocument()
    expect(screen.getByText('without VirusTotal')).toBeInTheDocument()
    expect(screen.getByText(/daily free limit/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the lookup of 8.8.8.8' })).toHaveAttribute(
      'href',
      '/lookups/5',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await expect.poll(() => continued).toBe(true)
  })

  it('explains an address with no import behind it', async () => {
    server.use(
      http.get(`${API}/api/v1/batches/${ID}`, () =>
        HttpResponse.json({ detail: 'no import with that id' }, { status: 404 }),
      ),
    )
    renderWithProviders(<BatchPage />, { path: '/import/:id', route: `/import/${ID}` })
    expect(await screen.findByText('This import does not exist')).toBeInTheDocument()
  })
})

describe('readTextFile', () => {
  it.each([
    ['UTF-8', [0xc3, 0xbc]],
    ['UTF-16 from Excel', [0xff, 0xfe, 0xfc, 0x00]],
    ['the older Windows encoding', [0xfc]],
  ])('reads %s', async (_, bytes) => {
    const text = await readTextFile(new File([new Uint8Array(bytes)], 'x.csv'))
    expect(text.replace('\ufeff', '')).toBe('ü')
  })
})
