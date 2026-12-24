import { Share2 } from 'lucide-react'

import { ComingSoon } from '@/components/feedback/ComingSoon'

export interface GraphNode {
  id: string
  label: string
  /** For example "ioc", "actor", "malware", "asn". Drives the node's style. */
  kind?: string
  /** 0–100 threat score, coloured with chartPalette.verdict when present. */
  score?: number | null
}

export interface GraphEdge {
  source: string
  target: string
  /** Why the two are linked, for example "shared ASN" or "same OTX pulse". */
  label?: string
}

export interface GraphCanvasProps {
  nodes: GraphNode[]
  edges: GraphEdge[]
  onNodeClick?: (node: GraphNode) => void
  height?: number
}

/**
 * Reserved wrapper for the campaign and knowledge graphs (Module 5).
 *
 * When the backend exposes graph data, render react-force-graph-2d or Cytoscape.js
 * here (load it lazily, it is large), take colours from `chartPalette` in
 * lib/domain.ts, and call `onNodeClick` with the clicked node. Pages use this
 * component, never the graph library directly, so the library can be swapped.
 */
export function GraphCanvas(props: GraphCanvasProps) {
  return (
    <ComingSoon
      module="M5"
      icon={Share2}
      title="Knowledge graph"
      height={props.height}
      description={`Indicators linked by shared infrastructure will appear here. ${props.nodes.length} nodes and ${props.edges.length} links are ready to draw.`}
    />
  )
}
