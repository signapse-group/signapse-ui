import type {
  GraphViewEdgeKind,
  GraphViewNodeKind,
  GraphViewResponse,
} from "@/app/lib/graph-view/definitions"

export const GRAPH_VIEW_NODE_KIND_ORDER = [
  "event",
  "asset",
  "news-article",
  "narrative",
] as const satisfies readonly GraphViewNodeKind[]

export const GRAPH_VIEW_EDGE_KIND_ORDER = [
  "event-asset",
  "news-article-event",
  "narrative-event",
  "narrative-asset",
] as const satisfies readonly GraphViewEdgeKind[]

export function toggleGraphViewKind<
  T extends GraphViewNodeKind | GraphViewEdgeKind,
>(enabledKinds: ReadonlySet<T>, kind: T) {
  const next = new Set(enabledKinds)
  if (next.has(kind)) next.delete(kind)
  else next.add(kind)
  return next
}

export function filterGraphViewByNodeKind(
  graphView: GraphViewResponse,
  enabledKinds: ReadonlySet<GraphViewNodeKind>
): GraphViewResponse {
  const nodes = graphView.nodes.filter((node) => enabledKinds.has(node.kind))
  const visibleNodeIds = new Set(nodes.map((node) => node.id))
  const edges = graphView.edges.filter(
    (edge) =>
      visibleNodeIds.has(edge.sourceNodeId) &&
      visibleNodeIds.has(edge.targetNodeId)
  )

  return { nodes, edges }
}
