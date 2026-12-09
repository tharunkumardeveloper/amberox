import { MarkerType, type Edge } from '@xyflow/react';
import {
  COLUMN_WIDTH,
  NODE_HEIGHT,
  NODE_WIDTH,
  ROW_HEIGHT,
  type GraphEdge,
  type GraphNode,
} from '../../lib/graph';
import { EDGE_COLOR, STATUS_LABEL } from './styles';
import type { FlowNode } from './TaskNode';

export type Placed = { x: number; y: number; band: number };
export type Positions = Map<string, Placed>;

const BAND_GAP = 64;

/**
 * Picks which sides an edge leaves and enters: straight down (or up) when it
 * wraps to another band, otherwise sideways in the direction of travel, so
 * snaked rows stay visibly connected.
 */
function edgeHandles(from: Placed, to: Placed) {
  if (to.band !== from.band) {
    return to.band > from.band
      ? { sourceHandle: 'sb', targetHandle: 'tt' }
      : { sourceHandle: 'st', targetHandle: 'tb' };
  }
  return to.x >= from.x
    ? { sourceHandle: 'sr', targetHandle: 'tl' }
    : { sourceHandle: 'sl', targetHandle: 'tr' };
}

const columnOf = (n: GraphNode) => Math.round(n.x / COLUMN_WIDTH);

/** Height of one band: the tallest column. */
function bandHeightOf(nodes: GraphNode[]): number {
  const perCol = new Map<number, number>();
  nodes.forEach((n) => perCol.set(columnOf(n), (perCol.get(columnOf(n)) ?? 0) + 1));
  return Math.max(1, ...perCol.values()) * ROW_HEIGHT;
}

/** Columns per band: the fewest bands that keep the zoom readable. */
function columnsPerBand(
  numCols: number,
  bandHeight: number,
  { width, height }: { width: number; height: number },
) {
  if (width <= 0 || height <= 0) return numCols;
  let best = { zoom: 0, per: numCols };
  for (let bands = 1; bands <= Math.min(4, numCols); bands++) {
    const cols = Math.ceil(numCols / bands);
    const fitWidth = (width * 0.85) / (cols * COLUMN_WIDTH);
    const fitHeight = (height * 0.85) / (bands * bandHeight + (bands - 1) * BAND_GAP);
    const zoom = Math.min(fitWidth, fitHeight, 1);
    if (zoom > best.zoom + 0.02) best = { zoom, per: cols };
    if (zoom >= 0.8) break;
  }
  return best.per;
}

/**
 * Long dependency chains are much wider than the panel, so fitting them in one
 * row makes every card unreadably small. Wrap the logical columns into 1–4
 * bands (like wrapped text), choosing the fewest bands that keep the zoom
 * readable. Bands snake (odd bands run right to left) so the edge that wraps
 * to the next band drops straight down instead of crossing the canvas.
 * Connectivity is untouched: only screen positions change.
 */
export function wrapLayout(nodes: GraphNode[], size: { width: number; height: number }) {
  const numCols = Math.max(1, ...nodes.map((n) => columnOf(n) + 1));
  const bandHeight = bandHeightOf(nodes);
  const per = columnsPerBand(numCols, bandHeight, size);
  const positions: Positions = new Map();
  for (const n of nodes) {
    const c = columnOf(n);
    const band = Math.floor(c / per);
    const slot = band % 2 === 0 ? c % per : per - 1 - (c % per);
    positions.set(n.id, { x: slot * COLUMN_WIDTH, y: band * (bandHeight + BAND_GAP) + n.y, band });
  }
  return { positions, bands: Math.ceil(numCols / per) };
}

/** Graph nodes → React Flow nodes at their wrapped positions. */
export function toFlowNodes(
  graphNodes: GraphNode[],
  positions: Positions,
  { upTo, reducedMotion }: { upTo?: number; reducedMotion: boolean },
): FlowNode[] {
  return graphNodes.map((n) => ({
    id: n.id,
    type: 'task' as const,
    position: positions.get(n.id) ?? { x: n.x, y: n.y },
    data: { ...n, isNew: n.bornAt === upTo && !reducedMotion },
    width: NODE_WIDTH,
    height: NODE_HEIGHT,
    draggable: false,
    connectable: false,
    ariaLabel: `${n.title}: ${STATUS_LABEL[n.status]}. ${n.subtitle}`,
  }));
}

function edgeStyle(e: GraphEdge) {
  const color = e.kind === 'flow' && e.active ? EDGE_COLOR.active : EDGE_COLOR[e.kind];
  const dash = { flow: undefined, pending: '3 5' } as Record<string, string | undefined>;
  return {
    color,
    style: {
      stroke: color,
      strokeWidth: e.kind === 'sendback' ? 2 : 1.6,
      strokeDasharray: e.kind in dash ? dash[e.kind] : '6 4',
      opacity: e.kind === 'pending' ? 0.7 : 1,
    },
  };
}

/** Graph edges → React Flow edges, with handles chosen from the node positions. */
export function toFlowEdges(
  graphEdges: GraphEdge[],
  positions: Positions,
  reducedMotion: boolean,
): Edge[] {
  const origin = { x: 0, y: 0, band: 0 };
  return graphEdges.map((e) => {
    const { color, style } = edgeStyle(e);
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      ...edgeHandles(positions.get(e.source) ?? origin, positions.get(e.target) ?? origin),
      type: 'smoothstep',
      animated: (e.active || e.kind === 'pending') && !reducedMotion,
      style,
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
    };
  });
}
