import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'

export default function OverviewPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Overview" description="Your recent lookups at a glance." />
      <GlassCard className="min-h-48" />
    </div>
  )
}
