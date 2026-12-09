/*
 * How might we visualise the plan growing over time from the agents' tasks?
 * → A live dependency graph: Mastermind's steps appear as nodes, Workhorse
 *   lights them up as it works, every Devil's Advocate review and fix is
 *   appended as new nodes, and the whole history can be scrubbed and replayed.
 *   The graph is a pure function of the event stream (lib/graph.ts).
 */
import { memo, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AgentIcon } from './AgentIcon';
import {
  buildGraph,
  COLUMN_WIDTH,
  NODE_HEIGHT,
  NODE_WIDTH,
  ROW_HEIGHT,
  type GraphEdge,
  type GraphNode,
  type NodeKind,
  type NodeStatus,
} from '../lib/graph';
import { SECTION_LABEL } from '../lib/format';
import type { AgentName, StreamEvent } from '../types';

type FlowNodeData = GraphNode & { isNew: boolean } & Record<string, unknown>;
type FlowNode = Node<FlowNodeData, 'task'>;

const STATUS_CLASS: Record<NodeStatus, string> = {
  pending: 'border-dashed border-stone-600 text-stone-300',
  working: 'border-sky-400 text-stone-100 shadow-[0_0_24px_-6px_rgba(56,189,248,0.7)]',
  done: 'border-emerald-400/70 text-stone-100',
  rejected: 'border-rose-400 text-stone-100 shadow-[0_0_24px_-8px_rgba(251,113,133,0.8)]',
  fixed: 'border-emerald-400 text-stone-100',
  attention: 'border-amber-400 text-stone-100',
};

const STATUS_DOT: Record<NodeStatus, string> = {
  pending: 'bg-stone-500',
  working: 'bg-sky-400',
  done: 'bg-emerald-400',
  rejected: 'bg-rose-400',
  fixed: 'bg-emerald-400',
  attention: 'bg-amber-400',
};

const STATUS_LABEL: Record<NodeStatus, string> = {
  pending: 'Queued',
  working: 'Working',
  done: 'Done',
  rejected: 'Sent back',
  fixed: 'Fixed',
  attention: 'Needs attention',
};

const KIND_AGENT: Record<NodeKind, AgentName> = {
  brief: 'system',
  mastermind: 'mastermind',
  step: 'workhorse',
  review: 'devils_advocate',
  fix: 'workhorse',
  final: 'system',
};

const KIND_ACCENT: Record<NodeKind, string> = {
  brief: 'text-stone-300',
  mastermind: 'text-amber-400',
  step: 'text-sky-400',
  review: 'text-rose-400',
  fix: 'text-emerald-400',
  final: 'text-amber-300',
};

/** Invisible connection points on every side, so edges can follow the snake layout. */
const HANDLES = [
  ['tl', 'target', Position.Left],
  ['tr', 'target', Position.Right],
  ['tt', 'target', Position.Top],
  ['tb', 'target', Position.Bottom],
  ['sl', 'source', Position.Left],
  ['sr', 'source', Position.Right],
  ['st', 'source', Position.Top],
  ['sb', 'source', Position.Bottom],
] as const;

type Placed = { x: number; y: number; band: number };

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

/** One task card in the graph (fixed 190×70 so the layout grid stays tight). */
const TaskNode = memo(function TaskNode({ data }: NodeProps<FlowNode>) {
  return (
    <div
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
      className={`flex flex-col justify-between rounded-xl border bg-stone-900/95 px-2.5 py-2 ${STATUS_CLASS[data.status]} ${data.isNew ? 'motion-node-pop' : ''}`}
    >
      {HANDLES.map(([id, type, position]) => (
        <Handle
          key={id}
          id={id}
          type={type}
          position={position}
          className="!opacity-0"
          isConnectable={false}
        />
      ))}
      <div className="flex min-w-0 items-center gap-1.5">
        <span className={`shrink-0 ${KIND_ACCENT[data.kind]}`}>
          <AgentIcon agent={KIND_AGENT[data.kind]} className="h-4 w-4" />
        </span>
        <p className="truncate text-[12px] leading-tight font-semibold" title={data.title}>
          {data.title}
        </p>
      </div>
      <p className="truncate text-[11px] leading-tight text-stone-400" title={data.subtitle}>
        {data.subtitle}
      </p>
      <div className="flex items-center gap-1">
        <span
          className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[data.status]} ${data.status === 'working' ? 'motion-safe:animate-pulse' : ''}`}
          aria-hidden="true"
        />
        <span className="text-[10px] text-stone-300">{STATUS_LABEL[data.status]}</span>
        {data.section ? (
          <span className="ml-auto truncate text-[10px] text-stone-400">
            {SECTION_LABEL[data.section]}
          </span>
        ) : null}
      </div>
    </div>
  );
});

const nodeTypes = { task: TaskNode };

const EDGE_COLOR = {
  flow: '#78716c',
  active: '#38bdf8',
  sendback: '#fb7185',
  pending: '#57534e',
} as const;

const BAND_GAP = 64;
/** Extra room on the right so the zoom controls never cover a card. */
const FIT_PADDING = { top: '16px', bottom: '16px', left: '16px', right: '52px' } as const;

/**
 * Long dependency chains are much wider than the panel, so fitting them in one
 * row makes every card unreadably small. Wrap the logical columns into 1–4
 * bands (like wrapped text), choosing the fewest bands that keep the zoom
 * readable. Bands snake (odd bands run right to left) so the edge that wraps
 * to the next band drops straight down instead of crossing the canvas.
 * Connectivity is untouched: only screen positions change.
 */
function wrapLayout(nodes: GraphNode[], width: number, height: number) {
  const col = (n: GraphNode) => Math.round(n.x / COLUMN_WIDTH);
  const numCols = Math.max(1, ...nodes.map((n) => col(n) + 1));
  const perCol = new Map<number, number>();
  nodes.forEach((n) => perCol.set(col(n), (perCol.get(col(n)) ?? 0) + 1));
  const bandHeight = Math.max(1, ...perCol.values()) * ROW_HEIGHT;
  let per = numCols;
  if (width > 0 && height > 0) {
    let bestZoom = 0;
    for (let bands = 1; bands <= Math.min(4, numCols); bands++) {
      const cols = Math.ceil(numCols / bands);
      const zoom = Math.min(
        (width * 0.85) / (cols * COLUMN_WIDTH),
        (height * 0.85) / (bands * bandHeight + (bands - 1) * BAND_GAP),
        1,
      );
      if (zoom > bestZoom + 0.02) {
        bestZoom = zoom;
        per = cols;
      }
      if (zoom >= 0.8) break;
    }
  }
  const positions = new Map<string, Placed>();
  for (const n of nodes) {
    const c = col(n);
    const band = Math.floor(c / per);
    const slot = band % 2 === 0 ? c % per : per - 1 - (c % per);
    positions.set(n.id, {
      x: slot * COLUMN_WIDTH,
      y: band * (bandHeight + BAND_GAP) + n.y,
      band,
    });
  }
  return { positions, bands: Math.ceil(numCols / per) };
}

interface TaskGraphProps {
  events: StreamEvent[];
  /** Show the graph as it was after this event index. */
  upTo: number;
  reducedMotion: boolean;
}

type Positions = Map<string, { x: number; y: number; band: number }>;

/** Graph nodes → React Flow nodes at their wrapped positions. */
function toFlowNodes(
  graphNodes: GraphNode[],
  positions: Positions,
  upTo: number | undefined,
  reducedMotion: boolean,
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
function toFlowEdges(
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

/** Tracks the panel size (it changes with the stage, tabs and window); ignores sub-8px jitter. */
function usePanelSize(ref: RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const wrapper = ref.current;
    if (!wrapper) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((prev) =>
        Math.abs(prev.width - width) < 8 && Math.abs(prev.height - height) < 8
          ? prev
          : { width, height },
      );
    });
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

function GraphCanvas({ events, upTo, reducedMotion }: TaskGraphProps) {
  const graph = useMemo(() => buildGraph(events, upTo), [events, upTo]);
  const { fitView } = useReactFlow();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const size = usePanelSize(wrapperRef);
  const layout = useMemo(
    () => wrapLayout(graph.nodes, size.width, size.height),
    [graph.nodes, size.width, size.height],
  );

  const nodes = useMemo(
    () => toFlowNodes(graph.nodes, layout.positions, upTo, reducedMotion),
    [graph, layout, upTo, reducedMotion],
  );
  const edges = useMemo(
    () => toFlowEdges(graph.edges, layout.positions, reducedMotion),
    [graph, layout, reducedMotion],
  );

  // Keep the WHOLE graph in frame: re-fit whenever nodes appear, the bands
  // change or the panel resizes, so no edge ever leads off-screen.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void fitView({ padding: FIT_PADDING, duration: reducedMotion ? 0 : 400, maxZoom: 1.1 });
    });
    return () => cancelAnimationFrame(frame);
  }, [graph.nodes.length, layout.bands, size.width, size.height, fitView, reducedMotion]);

  return (
    <div ref={wrapperRef} className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: FIT_PADDING, maxZoom: 1.1 }}
        minZoom={0.2}
        maxZoom={1.6}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        forceColorMode="dark"
      >
        <Background gap={24} color="#292524" />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
      <ul className="sr-only" aria-label="Task graph as a list">
        {graph.nodes.map((n) => (
          <li key={n.id}>
            {n.title}: {STATUS_LABEL[n.status]}. {n.subtitle}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** React Flow canvas for the agents' task graph (lazy-loaded to keep the first load small). */
export default function TaskGraph(props: TaskGraphProps) {
  return (
    <div
      className="grid-backdrop h-full min-h-[11rem] w-full overflow-hidden rounded-xl border border-stone-800 bg-stone-950/60"
      role="figure"
      aria-label="Task dependency graph built by the agents"
    >
      <ReactFlowProvider>
        <GraphCanvas {...props} />
      </ReactFlowProvider>
    </div>
  );
}
