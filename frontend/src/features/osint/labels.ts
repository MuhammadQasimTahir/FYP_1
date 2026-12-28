import type { EntityType, OsintSource } from '@/lib/api'

export const ENTITY_META: Record<EntityType, { label: string; mark: string }> = {
  threat_actor: { label: 'Threat actor', mark: 'bg-glass-strong text-fg' },
  malware: { label: 'Malware', mark: 'bg-brand-tint text-brand-200' },
  cve: { label: 'CVE', mark: 'bg-glass-strong text-fg' },
  indicator: { label: 'Indicator', mark: 'bg-info/15 text-info' },
}

export const STATE_META: Record<OsintSource['state'], { label: string; dot: string }> = {
  no_key: { label: 'No key', dot: 'bg-unknown' },
  waiting: { label: 'Not collected yet', dot: 'bg-unknown' },
  healthy: { label: 'Healthy', dot: 'bg-clean' },
  rate_limited: { label: 'Rate limited', dot: 'bg-suspicious' },
  failing: { label: 'Failing', dot: 'bg-malicious' },
}
