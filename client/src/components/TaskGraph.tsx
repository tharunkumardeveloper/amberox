/*
 * How might we visualise the plan growing over time from the agents' tasks?
 * → A live dependency graph: Mastermind's steps appear as nodes, Workhorse
 *   lights them up as it works, every Devil's Advocate review and fix is
 *   appended as new nodes, and the whole history can be scrubbed and replayed.
 *   The graph is a pure function of the event stream (lib/graph.ts).
 */
import { memo, useEffect, useMemo } from 'react';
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

/** One task card in the graph. */
const TaskNode = memo(function TaskNode({ data }: NodeProps<FlowNode>) {
  return (
    <div
      className={`w-[210px] rounded-xl border bg-stone-900/95 px-3 py-2.5 ${STATUS_CLASS[data.status]} ${data.isNew ? 'animate-rise' : ''}`}
    >
      <Handle type="target" position={Position.Left} className="!opacity-0" isConnectable={false} />
      <div className="flex items-center gap-2">
        <span className={KIND_ACCENT[data.kind]}>
          <AgentIcon agent={KIND_AGENT[data.kind]} className="h-4 w-4" />
        </span>
        <p className="truncate text-[13px] font-semibold" title={data.title}>
          {data.title}
        </p>
      </div>
      <p className="mt-1 truncate text-[11px] text-stone-400" title={data.subtitle}>
        {data.subtitle}
      </p>
      <div className="mt-1.5 flex items-center gap-1.5">
        <span className="rounded-full bg-stone-800 px-1.5 py-0.5 text-[10px] text-stone-300">
          {STATUS_LABEL[data.status]}
        </span>
        {data.section ? (
          <span className="rounded-full border border-stone-700 px-1.5 py-0.5 text-[10px] text-stone-300">
            {SECTION_LABEL[data.section]}
          </span>
        ) : null}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!opacity-0"
        isConnectable={false}
      />
    </div>
  );
});

const nodeTypes = { task: TaskNode };

/** How many of the newest graph columns the camera keeps in frame. */
const FOCUS_COLUMNS = 4;

interface TaskGraphProps {
  events: StreamEvent[];
  /** Show the graph as it was after this event index. */
  upTo: number;
  reducedMotion: boolean;
}

function GraphCanvas({ events, upTo, reducedMotion }: TaskGraphProps) {
  const graph = useMemo(() => buildGraph(events, upTo), [events, upTo]);
  const { fitView } = useReactFlow();

  const nodes: FlowNode[] = useMemo(
    () =>
      graph.nodes.map((n) => ({
        id: n.id,
        type: 'task' as const,
        position: { x: n.x, y: n.y },
        data: { ...n, isNew: n.bornAt === upTo && !reducedMotion },
        draggable: false,
        connectable: false,
        ariaLabel: `${n.title}: ${STATUS_LABEL[n.status]}. ${n.subtitle}`,
      })),
    [graph, upTo, reducedMotion],
  );

  const edges: Edge[] = useMemo(
    () =>
      graph.edges.map((e) => {
        const color = e.kind === 'sendback' ? '#fb7185' : e.active ? '#38bdf8' : '#78716c';
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          type: 'smoothstep',
          animated: e.active && !reducedMotion,
          style: {
            stroke: color,
            strokeWidth: e.kind === 'sendback' ? 2 : 1.75,
            strokeDasharray: e.kind === 'sendback' ? '6 4' : undefined,
          },
          markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
        };
      }),
    [graph, reducedMotion],
  );

  // Camera follows the growth: whenever nodes appear, frame the newest
  // columns (where the agents are working) at a readable zoom. The fit-view
  // control in the corner still shows the whole graph.
  useEffect(() => {
    const maxX = Math.max(0, ...graph.nodes.map((n) => n.x));
    const focus = graph.nodes
      .filter((n) => n.x >= maxX - (FOCUS_COLUMNS - 1) * COLUMN_WIDTH)
      .map((n) => ({ id: n.id }));
    const id = requestAnimationFrame(() => {
      void fitView({
        nodes: focus,
        padding: 0.2,
        duration: reducedMotion ? 0 : 450,
        maxZoom: 1.05,
      });
    });
    return () => cancelAnimationFrame(id);
    // Re-frame only when the node count changes, not on every status update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph.nodes.length, fitView, reducedMotion]);

  return (
    <>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1.1 }}
        minZoom={0.2}
        maxZoom={1.6}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        forceColorMode="dark"
      >
        <Background gap={28} color="#292524" />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
      <ul className="sr-only" aria-label="Task graph as a list">
        {graph.nodes.map((n) => (
          <li key={n.id}>
            {n.title}: {STATUS_LABEL[n.status]}. {n.subtitle}
          </li>
        ))}
      </ul>
    </>
  );
}

/** React Flow canvas for the agents' task graph (lazy-loaded to keep the first load small). */
export default function TaskGraph(props: TaskGraphProps) {
  return (
    <div
      className="grid-backdrop h-[24rem] w-full overflow-hidden rounded-xl border border-stone-800 bg-stone-950/60 sm:h-[28rem]"
      role="figure"
      aria-label="Task dependency graph built by the agents"
    >
      <ReactFlowProvider>
        <GraphCanvas {...props} />
      </ReactFlowProvider>
    </div>
  );
}
