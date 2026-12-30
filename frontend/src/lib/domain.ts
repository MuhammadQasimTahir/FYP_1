/**
 * Domain constants for ThreatLens. The UI reads labels, copy, icons and colours from
 * here and never hard-codes them, so a change in one place shows up everywhere.
 */
import {
  Ban,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  CircleX,
  Fingerprint,
  Globe,
  Hourglass,
  Link2,
  type LucideIcon,
  Mail,
  Server,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  ShieldX,
} from 'lucide-react'

import type { IocType, ProviderResult, ProviderStatus, Verdict } from '@/lib/api'

/** Build-plan modules, used to tag roadmap items in the navigation. */
export const MODULES = {
  M1: 'IOC Input & Parsing',
  M2: 'IOC Enrichment',
  M3: 'OSINT Collection',
  M4: 'AI Analysis',
  M5: 'Graph Correlation',
  M6: 'MITRE Mapper',
  M7: 'LLM Report & Leads',
  M8: 'Asset Monitoring',
  M9: 'Dashboard & Export',
  M10: 'Detection Rules',
} as const

export type ModuleTag = keyof typeof MODULES

// ---- Indicator types -------------------------------------------------------

export const IOC_TYPE_META: Record<IocType, { label: string; icon: LucideIcon }> = {
  ipv4: { label: 'IPv4', icon: Server },
  ipv6: { label: 'IPv6', icon: Server },
  domain: { label: 'Domain', icon: Globe },
  url: { label: 'URL', icon: Link2 },
  md5: { label: 'MD5', icon: Fingerprint },
  sha1: { label: 'SHA-1', icon: Fingerprint },
  sha256: { label: 'SHA-256', icon: Fingerprint },
  email: { label: 'Email', icon: Mail },
}

export const IP_TYPES: readonly IocType[] = ['ipv4', 'ipv6']

// ---- Verdicts ---------------------------------------------------------------

export interface VerdictMeta {
  label: string
  description: string
  icon: LucideIcon
  /** CSS colour, for SVG strokes and charts. */
  color: string
  text: string
  border: string
  bg: string
  fill: string
}

/** Verdict colours are only for verdict badges, gauges and score bars. */
export const VERDICT_META: Record<Verdict, VerdictMeta> = {
  malicious: {
    label: 'Malicious',
    description: 'Score 60 or more, and at least 2 services flag it.',
    icon: ShieldX,
    color: 'var(--color-malicious)',
    text: 'text-malicious',
    border: 'border-malicious/45',
    bg: 'bg-malicious/16',
    fill: 'bg-malicious',
  },
  suspicious: {
    label: 'Suspicious',
    description: 'Score 30 or more, 1 service flags it, or it is in our OSINT feed. Worth a closer look.',
    icon: ShieldAlert,
    color: 'var(--color-suspicious)',
    text: 'text-suspicious',
    border: 'border-suspicious/45',
    bg: 'bg-suspicious/16',
    fill: 'bg-suspicious',
  },
  clean: {
    label: 'Clean',
    description: 'Score below 30. At least 2 services answered, and none flags it.',
    icon: ShieldCheck,
    color: 'var(--color-clean)',
    text: 'text-clean',
    border: 'border-clean/45',
    bg: 'bg-clean/16',
    fill: 'bg-clean',
  },
  unknown: {
    label: 'Unknown',
    description: 'Fewer than 2 services answered, and none flags it.',
    icon: ShieldQuestion,
    color: 'var(--color-unknown)',
    text: 'text-unknown',
    border: 'border-unknown/40',
    bg: 'bg-unknown/16',
    fill: 'bg-unknown',
  },
}

export const VERDICT_ORDER: readonly Verdict[] = ['malicious', 'suspicious', 'clean', 'unknown']

// ---- Provider statuses ---------------------------------------------------------

export const STATUS_META: Record<ProviderStatus, { label: string; icon: LucideIcon; answered: boolean }> = {
  ok: { label: 'Answered', icon: CircleCheck, answered: true },
  not_found: { label: 'No record', icon: CircleSlash, answered: true },
  skipped: { label: 'Skipped', icon: CircleDashed, answered: false },
  unsupported: { label: 'Not applicable', icon: Ban, answered: false },
  rate_limited: { label: 'Rate limited', icon: Hourglass, answered: false },
  error: { label: 'Error', icon: CircleX, answered: false },
}

// ---- Providers -------------------------------------------------------------------

export interface ProviderMeta {
  name: string
  initials: string
  covers: string
  freeTier: string
  signup: string
  /** The name of its key in the backend .env, or null when it needs none. */
  envVar: string | null
  ipOnly: boolean
  /** A credit its licence requires us to show with its data. */
  credit?: { text: string; url: string }
}

export const PROVIDER_META: Record<string, ProviderMeta> = {
  virustotal: {
    name: 'VirusTotal',
    initials: 'VT',
    covers: 'IPs, domains, URLs and file hashes',
    freeTier: '4 requests a minute, 500 a day',
    signup: 'virustotal.com → profile → API key',
    envVar: 'VT_API_KEY',
    ipOnly: false,
  },
  abuseipdb: {
    name: 'AbuseIPDB',
    initials: 'AB',
    covers: 'IP addresses only',
    freeTier: '1,000 checks a day',
    signup: 'abuseipdb.com → Account → API',
    envVar: 'ABUSEIPDB_API_KEY',
    ipOnly: true,
  },
  otx: {
    name: 'AlienVault OTX',
    initials: 'OTX',
    covers: 'IPs, domains, URLs and file hashes',
    freeTier: 'Free with an account',
    signup: 'otx.alienvault.com → Settings → API key',
    envVar: 'OTX_API_KEY',
    ipOnly: false,
  },
  urlscan: {
    name: 'URLScan.io',
    initials: 'US',
    covers: 'Domains and URLs. For IPs, lists the pages on them',
    freeTier: 'Free with an account: scans of the last 30 days',
    signup: 'urlscan.io → sign up → Settings & API',
    envVar: 'URLSCAN_API_KEY',
    ipOnly: false,
  },
  shodan: {
    name: 'Shodan',
    initials: 'SH',
    covers: 'IP addresses only: open ports and known vulnerabilities. No score',
    freeTier: 'InternetDB: free for non-commercial use, updated weekly',
    signup: 'no key needed',
    envVar: null,
    ipOnly: true,
  },
  whois: {
    name: 'WHOIS',
    initials: 'WH',
    covers: 'Domains and IPs: who registered them and when. No score',
    freeTier: '10 requests in 10 seconds',
    signup: 'no key needed',
    envVar: null,
    ipOnly: false,
  },
  ipinfo: {
    name: 'ipinfo.io',
    initials: 'IP',
    covers: 'IP addresses only: country and network. No score',
    freeTier: 'IPinfo Lite: unlimited',
    signup: 'ipinfo.io → sign up → Token',
    envVar: 'IPINFO_TOKEN',
    ipOnly: true,
    credit: { text: 'IP address data powered by IPinfo', url: 'https://ipinfo.io' },
  },
}

/** Our own OSINT feed. It gives evidence like a provider, but is not a service that we ask. */
const OSINT_FEED_META: ProviderMeta = {
  name: 'Our OSINT feed',
  initials: 'OS',
  covers: 'Indicators that our OSINT sources reported',
  freeTier: 'Collected by this app',
  signup: 'see the OSINT Feed page',
  envVar: null,
  ipOnly: false,
}

/** The providers the backend calls today, in display order. */
export const KNOWN_PROVIDERS = Object.keys(PROVIDER_META)

/** Metadata for any provider, including ones the backend adds later. */
export function providerMeta(provider: string): ProviderMeta {
  if (provider === 'osint') return OSINT_FEED_META
  return (
    PROVIDER_META[provider] ?? {
      name: provider.charAt(0).toUpperCase() + provider.slice(1),
      initials: provider.slice(0, 2).toUpperCase(),
      covers: 'See the backend for details',
      freeTier: 'Unknown',
      signup: 'See the provider’s website',
      envVar: `${provider.toUpperCase()}_API_KEY`,
      ipOnly: false,
    }
  )
}

/**
 * A calm, plain explanation of a provider's result. `detail` is the raw backend
 * reason when the headline rewrites it.
 */
export function describeProviderResult(result: ProviderResult): { headline: string; detail?: string } {
  const { status, reason } = result
  const raw = reason.trim()
  switch (status) {
    case 'ok':
      return { headline: raw || 'Answered.' }
    case 'not_found':
      return { headline: 'This provider has no record of this indicator.' }
    case 'skipped':
      return raw === 'no API key set'
        ? { headline: 'No API key configured on the server.' }
        : { headline: 'Skipped.', detail: raw || undefined }
    case 'unsupported':
      return providerMeta(result.provider).ipOnly
        ? { headline: 'This provider only supports IP addresses.' }
        : { headline: 'This provider does not cover this kind of indicator.', detail: raw || undefined }
    case 'rate_limited':
      return { headline: 'Rate limited, try again in a minute.', detail: raw || undefined }
    case 'error':
      return {
        headline: describeError(raw, providerMeta(result.provider).envVar !== null),
        detail: raw || undefined,
      }
  }
}

function describeError(reason: string, needsKey: boolean): string {
  if (needsKey && /^HTTP 40[13]/.test(reason))
    return 'The provider rejected the server’s API key. Check it in the backend .env.'
  if (/^HTTP 5\d\d/.test(reason)) return 'The provider had a server error.'
  if (reason.endsWith('Timeout')) return 'The provider took too long to answer.'
  if (/Connect|Network/i.test(reason)) return 'The server could not connect to this provider.'
  return 'This provider could not answer.'
}

// ---- Examples and charts ---------------------------------------------------------

export const EXAMPLE_IOCS = [
  { label: 'Tor exit IP', value: '185.220.101.1' },
  { label: 'Domain', value: 'example.com' },
  { label: 'EICAR hash', value: '44d88612fea8a8f36de82e1278abb02f' },
  { label: 'Defanged URL', value: 'hxxp://example[.]com/test' },
] as const

/** Colours for charts, so every future chart matches the theme. */
export const chartPalette = {
  brand: ['#3DE8BC', '#00D9A3', '#00A87C', '#0A8567', '#0F5A4B'],
  verdict: {
    malicious: '#FF5C7A',
    suspicious: '#FFB454',
    clean: '#00D9A3',
    unknown: '#8595A6',
  } satisfies Record<Verdict, string>,
  grid: '#22354D',
  axis: '#8595A6',
  text: '#E6EDF3',
  tooltipBg: '#0D1B2A',
} as const
