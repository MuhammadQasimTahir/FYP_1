import {
  BellRing,
  Download,
  FileText,
  FileUp,
  Grid3x3,
  History,
  LayoutDashboard,
  type LucideIcon,
  Rss,
  ScanSearch,
  ServerCog,
  Share2,
} from 'lucide-react'
import type { ComponentType } from 'react'

import { loadHistoryPage } from '@/features/history'
import { loadBatchPage, loadImportPage } from '@/features/import'
import { loadLookupDetailPage, loadLookupPage } from '@/features/lookup'
import { loadOsintPage } from '@/features/osint'
import { loadOverviewPage } from '@/features/overview'
import { loadProvidersPage } from '@/features/providers'
import type { ModuleTag } from '@/lib/domain'

export type NavGroup = 'analyze' | 'system' | 'roadmap'

export const NAV_GROUP_LABELS: Record<NavGroup, string> = {
  analyze: 'Analyze',
  system: 'System',
  roadmap: 'Coming soon',
}

export interface AppRoute {
  id: string
  /** Absolute path, as it appears in the address bar. */
  path: string
  title: string
  description: string
  icon: LucideIcon
  group: NavGroup
  /** Build-plan module this screen belongs to. */
  module?: ModuleTag
  /** Disabled routes show in the navigation as "coming soon" and are not routable. */
  enabled: boolean
  /** Show in the sidebar and command palette. */
  nav: boolean
  load?: () => Promise<{ default: ComponentType }>
}

/**
 * The single list of screens. To add a feature: build its page in
 * src/features/<name>/, export a loader from its index.ts, add an entry here and
 * set enabled: true. The router, sidebar, breadcrumb and command palette all read
 * from this list.
 */
export const appRoutes: AppRoute[] = [
  {
    id: 'overview',
    path: '/',
    title: 'Overview',
    description: 'Your recent lookups at a glance.',
    icon: LayoutDashboard,
    group: 'analyze',
    module: 'M9',
    enabled: true,
    nav: true,
    load: loadOverviewPage,
  },
  {
    id: 'lookup',
    path: '/lookup',
    title: 'IOC Analyzer',
    description: 'Enrich one indicator across every threat intelligence source.',
    icon: ScanSearch,
    group: 'analyze',
    module: 'M2',
    enabled: true,
    nav: true,
    load: loadLookupPage,
  },
  {
    id: 'lookup-detail',
    path: '/lookups/:id',
    title: 'Lookup',
    description: 'A saved lookup.',
    icon: ScanSearch,
    group: 'analyze',
    module: 'M2',
    enabled: true,
    nav: false,
    load: loadLookupDetailPage,
  },
  {
    id: 'bulk-import',
    path: '/import',
    title: 'Bulk Import',
    description: 'Import indicators from a CSV file, a text or a STIX 2.1 file.',
    icon: FileUp,
    group: 'analyze',
    module: 'M1',
    enabled: true,
    nav: true,
    load: loadImportPage,
  },
  {
    id: 'batch',
    path: '/import/:id',
    title: 'Import results',
    description: 'The indicators of one import.',
    icon: FileUp,
    group: 'analyze',
    module: 'M1',
    enabled: true,
    nav: false,
    load: loadBatchPage,
  },
  {
    id: 'osint',
    path: '/osint',
    title: 'OSINT Feed',
    description: 'Threat reports collected from open sources on a schedule.',
    icon: Rss,
    group: 'analyze',
    module: 'M3',
    enabled: true,
    nav: true,
    load: loadOsintPage,
  },
  {
    id: 'history',
    path: '/history',
    title: 'History',
    description: 'Lookups made in this browser.',
    icon: History,
    group: 'analyze',
    module: 'M9',
    enabled: true,
    nav: true,
    load: loadHistoryPage,
  },
  {
    id: 'providers',
    path: '/providers',
    title: 'Providers',
    description: 'Which threat intelligence sources are answering.',
    icon: ServerCog,
    group: 'system',
    module: 'M2',
    enabled: true,
    nav: true,
    load: loadProvidersPage,
  },
  {
    id: 'graph',
    path: '/graph',
    title: 'Knowledge Graph',
    description: 'Campaigns linked by shared infrastructure.',
    icon: Share2,
    group: 'roadmap',
    module: 'M5',
    enabled: false,
    nav: true,
  },
  {
    id: 'mitre',
    path: '/mitre',
    title: 'ATT&CK Heatmap',
    description: 'MITRE ATT&CK technique coverage across your intelligence.',
    icon: Grid3x3,
    group: 'roadmap',
    module: 'M6',
    enabled: false,
    nav: true,
  },
  {
    id: 'reports',
    path: '/reports',
    title: 'Reports',
    description: 'Grounded intelligence reports and hunting leads.',
    icon: FileText,
    group: 'roadmap',
    module: 'M7',
    enabled: false,
    nav: true,
  },
  {
    id: 'alerts',
    path: '/alerts',
    title: 'Asset Alerts',
    description: 'Alerts when your domains or brand show up.',
    icon: BellRing,
    group: 'roadmap',
    module: 'M8',
    enabled: false,
    nav: true,
  },
  {
    id: 'export',
    path: '/export',
    title: 'Export',
    description: 'PDF, STIX 2.1, HTML, JSON and CSV export.',
    icon: Download,
    group: 'roadmap',
    module: 'M9',
    enabled: false,
    nav: true,
  },
]

export function findRoute(id: string): AppRoute | undefined {
  return appRoutes.find((r) => r.id === id)
}
