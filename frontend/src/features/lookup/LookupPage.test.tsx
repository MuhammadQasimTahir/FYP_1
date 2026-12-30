import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { useHistoryStore } from '@/features/history/store'

import { maliciousPartial } from '../../../test/fixtures'
import { API } from '../../../test/msw/handlers'
import { server } from '../../../test/msw/server'
import { renderWithProviders } from '../../../test/render'
import LookupPage from './LookupPage'

async function lookUp(ioc: string) {
  const user = userEvent.setup()
  renderWithProviders(<LookupPage />, { path: '/lookup', route: '/lookup' })
  const input = screen.getByLabelText('Indicator of compromise')
  await user.clear(input)
  // user-event reads [ and { as key names, so they are doubled to type them literally.
  await user.type(
    input,
    ioc.replace(/[[{]/g, (c) => c + c),
  )
  await user.keyboard('{Enter}')
  return { user, input }
}

describe('IOC Analyzer', () => {
  it('shows the verdict, every source and saves the lookup to history', async () => {
    await lookUp('185.220.101[.]1')
    await screen.findByRole('heading', { name: 'Sources' }, { timeout: 3000 })
    expect(screen.getAllByRole('img', { name: 'Verdict: Malicious' }).length).toBeGreaterThan(1)
    expect(screen.getByText('185.220.101.1', { selector: 'p' })).toBeInTheDocument()
    const sources = screen.getByRole('heading', { name: 'Sources' }).closest('section')
    if (!sources) throw new Error('no sources section')
    expect(within(sources).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText(/Answered in/)).toBeInTheDocument()
    expect(screen.getByText('Flagged by VirusTotal and AbuseIPDB.')).toBeInTheDocument()

    const saved = useHistoryStore.getState().entries[0]
    expect(saved).toMatchObject({ id: maliciousPartial.id, ioc: '185.220.101.1', verdict: 'malicious' })
    expect(saved?.providers.map((p) => p.status)).toEqual(['ok', 'ok', 'error'])
  })

  it('shows a partial-result banner when one source failed', async () => {
    await lookUp('185.220.101.1')
    const banner = await screen.findByText('Partial result', undefined, { timeout: 3000 })
    expect(banner.closest('[role="status"]')).toHaveTextContent('AlienVault OTX did not answer')
    expect(
      within(banner.closest('[role="status"]')!).getByRole('button', { name: 'Run again' }),
    ).toBeInTheDocument()
  })

  it('shows a 422 from the API inline under the input', async () => {
    await lookUp('192.168.1.10')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('192.168.1.10 is a private or reserved address')
    expect(screen.getByLabelText('Indicator of compromise')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('heading', { name: 'Sources' })).not.toBeInTheDocument()
    expect(useHistoryStore.getState().entries).toHaveLength(0)
  })

  it('shows who reported the indicator in our own feed', async () => {
    await lookUp('18.182.128.6')
    const heading = await screen.findByRole('heading', { name: 'Reported in our OSINT feed' })
    const section = heading.closest('section')!
    expect(section).toHaveTextContent('ThreatFox')
    expect(section).toHaveTextContent('Cobalt Strike, control server')
    expect(section).toHaveTextContent('2 reports')
    expect(within(section).getByRole('link', { name: 'Report on ThreatFox' })).toHaveAttribute(
      'href',
      'https://threatfox.abuse.ch/ioc/41/',
    )
    expect(screen.getAllByRole('img', { name: 'Verdict: Suspicious' }).length).toBeGreaterThan(0)
    expect(screen.getByText('Our OSINT feed')).toBeInTheDocument()
  })

  it('explains when no API keys are configured', async () => {
    await lookUp('example.com')
    expect(await screen.findByText('No API keys are configured on the server')).toBeInTheDocument()
    expect(screen.getAllByText('No API key configured on the server.')).toHaveLength(2)
  })

  it('checks the input before calling the API', async () => {
    const user = userEvent.setup()
    renderWithProviders(<LookupPage />, { path: '/lookup', route: '/lookup' })
    await user.click(screen.getByRole('button', { name: 'Analyze indicator' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter an indicator to look up.')
  })

  it('offers a retry when the server fails', async () => {
    server.use(
      http.post(`${API}/api/v1/lookup`, () => HttpResponse.json({ detail: 'boom' }, { status: 500 })),
    )
    await lookUp('8.8.8.8')
    expect(await screen.findByText('The API hit an error')).toBeInTheDocument()
    server.resetHandlers()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Sources' })).toBeInTheDocument()
  })
})
