import { GlassCard } from '@/components/glass/GlassCard'
import { PageHeader } from '@/components/layout/PageHeader'

export default function ProvidersPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Providers" description="Which threat intelligence sources are answering." />
      <GlassCard className="min-h-48" />
    </div>
  )
}
