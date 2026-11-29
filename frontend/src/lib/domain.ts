/**
 * Domain constants for ThreatLens. The UI reads labels, copy and colours from here
 * and never hard-codes them, so a change in one place shows up everywhere.
 */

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
