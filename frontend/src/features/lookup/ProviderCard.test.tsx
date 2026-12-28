import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import type { ProviderResult } from '@/lib/api'

import { abuseipdbMalicious, otxTimeout, virustotalMalicious } from '../../../test/fixtures'
import { ProviderCard } from './ProviderCard'

function renderCard(result: ProviderResult) {
  return render(
    <TooltipProvider>
      <ProviderCard result={result} />
    </TooltipProvider>,
  )
}

const base = { data: {}, cached: false, score: null, label: 'unknown' } as const

describe('ProviderCard', () => {
  it('ok: shows the score bar, the verdict and the reason', () => {
    renderCard(virustotalMalicious)
    expect(screen.getByRole('heading', { name: 'VirusTotal' })).toBeInTheDocument()
    expect(screen.getByText('Answered')).toBeInTheDocument()
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByRole('img', { name: 'Verdict: Malicious' })).toBeInTheDocument()
    expect(screen.getByText(virustotalMalicious.reason)).toBeInTheDocument()
  })

  it('ok + cached: marks the answer as served from cache', () => {
    renderCard(abuseipdbMalicious)
    expect(screen.getByText('Served from cache')).toBeInTheDocument()
  })

  it('not_found: explains there is no record', () => {
    renderCard({
      ...base,
      provider: 'virustotal',
      status: 'not_found',
      reason: 'no record of this indicator',
    })
    expect(screen.getByText('No record')).toBeInTheDocument()
    expect(screen.getByText('This provider has no record of this indicator.')).toBeInTheDocument()
    expect(screen.queryByRole('meter')).not.toBeInTheDocument()
  })

  it('skipped: says no API key is configured on the server', () => {
    renderCard({ ...base, provider: 'otx', status: 'skipped', reason: 'no API key set' })
    expect(screen.getByText('Skipped')).toBeInTheDocument()
    expect(screen.getByText('No API key configured on the server.')).toBeInTheDocument()
  })

  it('unsupported: AbuseIPDB explains it only covers IPs', () => {
    renderCard({
      ...base,
      provider: 'abuseipdb',
      status: 'unsupported',
      reason: 'does not cover domain indicators',
    })
    expect(screen.getByText('Not applicable')).toBeInTheDocument()
    expect(screen.getByText('This provider only supports IP addresses.')).toBeInTheDocument()
  })

  it('error: a timeout gets calm copy and keeps the raw reason', () => {
    renderCard(otxTimeout)
    expect(screen.getByText('Error')).toBeInTheDocument()
    expect(screen.getByText('The provider took too long to answer.')).toBeInTheDocument()
    expect(screen.getByText('ReadTimeout')).toBeInTheDocument()
  })

  it('rate limited: says to try again in a minute', () => {
    renderCard({
      ...otxTimeout,
      provider: 'virustotal',
      status: 'rate_limited',
      reason: 'HTTP 429 (rate limited, try again later)',
    })
    expect(screen.getByText('Rate limited, try again in a minute.')).toBeInTheDocument()
  })

  it('ipinfo.io: shows the credit its licence requires', () => {
    renderCard({ ...base, provider: 'ipinfo', status: 'ok', reason: 'located in Germany' })
    expect(screen.getByRole('link', { name: 'IP address data powered by IPinfo' })).toHaveAttribute(
      'href',
      'https://ipinfo.io',
    )
  })

  it('a service without a key is not blamed on the key', () => {
    renderCard({ ...base, provider: 'whois', status: 'error', reason: 'HTTP 403' })
    expect(screen.getByText('This provider could not answer.')).toBeInTheDocument()
  })

  it('shows unknown providers by name and renders nested details as text', async () => {
    renderCard({
      ...virustotalMalicious,
      provider: 'censys',
      data: { ports: [22, 8080], owner: { name: '<b>not html</b>' }, asn: 60729 },
    })
    expect(screen.getByRole('heading', { name: 'Censys' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(screen.getByText('<b>not html</b>')).toBeInTheDocument()
    expect(screen.getByText('8080')).toBeInTheDocument()
    expect(screen.getByText('60729')).toBeInTheDocument()
    expect(screen.getByText('ASN')).toBeInTheDocument()
    expect(document.querySelector('b')).toBeNull()
  })
})
