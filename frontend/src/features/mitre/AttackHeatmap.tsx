import { Grid3x3 } from 'lucide-react'

import { ComingSoon } from '@/components/feedback/ComingSoon'

export interface AttackTechnique {
  /** ATT&CK technique id, for example "T1566" or "T1566.002". */
  id: string
  name: string
  tactic?: string
  /** 0–100 weight for the cell colour. */
  score: number
}

export interface AttackHeatmapProps {
  techniques: AttackTechnique[]
  onTechniqueClick?: (technique: AttackTechnique) => void
  height?: number
}

/**
 * Reserved wrapper for the MITRE ATT&CK heatmap (Module 6).
 *
 * Build the grid with visx or D3 here (lazy-loaded), tactics as columns and
 * techniques as cells, colours from `chartPalette`. Every cell needs a text label
 * or tooltip, never colour alone.
 */
export function AttackHeatmap(props: AttackHeatmapProps) {
  return (
    <ComingSoon
      module="M6"
      icon={Grid3x3}
      title="ATT&CK heatmap"
      height={props.height}
      description={`Technique coverage across your intelligence will appear here. ${props.techniques.length} techniques are ready to plot.`}
    />
  )
}
