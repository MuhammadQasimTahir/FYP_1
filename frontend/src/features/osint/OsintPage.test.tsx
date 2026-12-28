import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { OsintItem, OsintSource } from '@/lib/api'

import { API } from '../../../test/msw/handlers'
import { server } from '../../../test/msw/server'
import { renderWithProviders } from '../../../test/render'
import OsintPage from './OsintPage'
import { splitByEntity } from './split-by-entity'

const now = new Date().toISOString()

function source(extra: Partial<OsintSource> = {}): OsintSource {
  return {
    source_id: 2,
    name: 'ThreatFox',
    state: 'healthy',
    running: false,
    key_name: 'ABUSECH_AUTH_KEY',
    interval_minutes: 30,
    next_run_at: null,
    item_count: 2,
    last_run: {
      started_at: now,
      seconds: 1.5,
      received: 12,
      added: 2,
      duplicates: 10,
      unreadable: 0,
      detail: null,
    },
    ...extra,
  }
}

const item: OsintItem = {
  item_id: '7b0c5a52-6a4e-4a57-9d5c-0a4f3a1f2b11',
  source: 'ThreatFox',
  title: 'Cobalt Strike, control server: 185.220.101.1:443',
  url: 'https://threatfox.abuse.ch/ioc/41/',
  body: 'Indicator: 185.220.101.1:443\nMalware: Cobalt Strike',
  published_at: now,
  collected_at: now,
  entities: [
    { type: 'indicator', name: '185.220.101.1', ioc_type: 'ipv4', confidence: 1 },
    { type: 'malware', name: 'Cobalt Strike', ioc_type: null, confidence: 0.75 },
  ],
}

const second: OsintItem = {
  ...item,
  item_id: '7b0c5a52-6a4e-4a57-9d5c-0a4f3a1f2b12',
  title: 'Second report',
  entities: [],
}

function open(sources: OsintSource[], pages: Record<string, { items: OsintItem[]; next: string | null }>) {
  const asked: string[] = []
  server.use(
    http.get(`${API}/api/v1/osint/sources`, () => HttpResponse.json(sources)),
    http.get(`${API}/api/v1/osint/items`, ({ request }) => {
      const { search } = new URL(request.url)
      asked.push(search)
      return HttpResponse.json(pages[search] ?? { items: [], next: null })
    }),
  )
  renderWithProviders(<OsintPage />, { path: '/osint', route: '/osint' })
  return { asked, user: userEvent.setup() }
}

describe('OSINT Feed', () => {
  it('shows each source with its duplicates, and why one is failing', async () => {
    const failing = source({ source_id: 3, name: 'URLhaus', state: 'failing' })
    failing.last_run = { ...failing.last_run!, detail: 'it answered with HTTP 500' }
    open([source(), failing], { '': { items: [item], next: null } })

    const health = await screen.findByRole('list', { name: 'Collection health' })
    expect(within(health).getByText(/2 new, 10 duplicates removed/)).toBeInTheDocument()
    expect(within(health).getByText('Failing')).toBeInTheDocument()
    expect(within(health).getByText(/it answered with HTTP 500/)).toBeInTheDocument()
  })

  it('opens an item with its text defanged and its entities highlighted', async () => {
    const { user } = open([source()], { '': { items: [item], next: null } })
    await user.click(await screen.findByRole('button', { expanded: false, name: /control server/ }))

    expect(screen.queryByText(/185\.220\.101\.1/)).not.toBeInTheDocument()
    expect(screen.getAllByText('185[.]220[.]101[.]1', { selector: 'mark' })).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Enrich 185.220.101.1' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Report on ThreatFox' })).toHaveAttribute('href', item.url)
  })

  it('loads the next page and filters', async () => {
    const { asked, user } = open([source()], {
      '': { items: [item], next: 'abc' },
      '?after=abc': { items: [second], next: null },
    })
    await user.click(await screen.findByRole('button', { name: 'Show more' }))
    expect(await screen.findByText('Second report')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Filter by source'), 'ThreatFox')
    expect(await screen.findByText('No items match these filters.')).toBeInTheDocument()
    expect(asked).toContain('?source_id=2')
  })

  it('says which key is missing', async () => {
    open([source({ state: 'no_key', last_run: null, item_count: 0 })], {})
    expect(await screen.findByText('No items yet')).toBeInTheDocument()
    expect(screen.getByText(/Add ABUSECH_AUTH_KEY to the backend \.env/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Collect now' })).toBeDisabled()
  })
})

describe('splitByEntity', () => {
  it('prefers the longest name and ignores case', () => {
    const entity = (name: string) => ({ ...item.entities[1]!, name })
    const parts = splitByEntity('see HTTP://a.com/x+y now', [entity('a.com'), entity('http://a.com/x+y')])
    expect(parts.map((p) => [p.text, p.entity?.name])).toEqual([
      ['see ', undefined],
      ['HTTP://a.com/x+y', 'http://a.com/x+y'],
      [' now', undefined],
    ])
  })
})
