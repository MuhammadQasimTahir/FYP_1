import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'

export default function HistoryPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="History" description="Lookups made in this browser." />
      <GlassCard className="min-h-48" />
    </div>
  )
}
