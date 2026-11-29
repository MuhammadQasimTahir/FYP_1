import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'

export default function LookupPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="IOC Analyzer"
        description="Enrich one indicator across every threat intelligence source."
      />
      <GlassCard className="min-h-48" />
    </div>
  )
}
