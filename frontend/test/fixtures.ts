import type { LookupResponse, ProviderResult } from '../src/lib/api/schemas'

/**
 * Sample API responses, shaped like the README example and the backend's real
 * answers. Tests and the Playwright smoke test only; production code never uses these.
 */

export const virustotalMalicious: ProviderResult = {
  provider: 'virustotal',
  status: 'ok',
  score: 100,
  reason: '12 of 94 engines flag it as malicious, 2 as suspicious',
  data: {
    last_analysis_stats: { malicious: 12, suspicious: 2, harmless: 58, undetected: 22, timeout: 0 },
    country: 'DE',
    asn: 60729,
  },
  cached: false,
  label: 'malicious',
}

export const abuseipdbMalicious: ProviderResult = {
  provider: 'abuseipdb',
  status: 'ok',
  score: 100,
  reason: 'abuse confidence 100% from 481 reports in the last 90 days',
  data: { countryCode: 'DE', domain: 'artikel10.org', totalReports: 481, isWhitelisted: false },
  cached: true,
  label: 'malicious',
}

export const otxTimeout: ProviderResult = {
  provider: 'otx',
  status: 'error',
  score: null,
  reason: 'ReadTimeout',
  data: {},
  cached: false,
  label: 'unknown',
}

/** A malicious IP where OTX timed out: the partial-failure case. */
export const maliciousPartial: LookupResponse = {
  id: 42,
  ioc: '185.220.101.1',
  ioc_type: 'ipv4',
  verdict: 'malicious',
  score: 100,
  reasons: [`virustotal: ${virustotalMalicious.reason}`, `abuseipdb: ${abuseipdbMalicious.reason}`],
  providers: [virustotalMalicious, abuseipdbMalicious, otxTimeout],
  created_at: '2026-11-29T10:48:07.194Z',
}

/** What the backend returns with no API keys configured. */
export const allSkipped: LookupResponse = {
  id: 7,
  ioc: 'example.com',
  ioc_type: 'domain',
  verdict: 'unknown',
  score: null,
  reasons: ['whois: example.com was registered on 1995-08-14'],
  providers: [
    {
      provider: 'virustotal',
      status: 'skipped',
      score: null,
      reason: 'no API key set',
      data: {},
      cached: false,
      label: 'unknown',
    },
    {
      provider: 'abuseipdb',
      status: 'unsupported',
      score: null,
      reason: 'does not cover domain indicators',
      data: {},
      cached: false,
      label: 'unknown',
    },
    {
      provider: 'otx',
      status: 'skipped',
      score: null,
      reason: 'no API key set',
      data: {},
      cached: false,
      label: 'unknown',
    },
    {
      provider: 'whois',
      status: 'ok',
      score: null,
      reason: 'example.com was registered on 1995-08-14',
      data: { registered_domain: 'example.com' },
      cached: false,
      label: 'unknown',
    },
  ],
  created_at: '2026-11-29T10:50:00.000Z',
}

export const privateIpError = {
  detail: '192.168.1.10 is a private or reserved address, so no threat feed has data on it',
}
