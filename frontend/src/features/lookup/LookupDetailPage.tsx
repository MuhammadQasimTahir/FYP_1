import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'

export default function LookupDetailPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Lookup" description="A saved lookup." />
      <GlassCard className="min-h-48" />
    </div>
  )
}
