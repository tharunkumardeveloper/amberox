/*
 * How might we visualise the plan growing over time from the agents' tasks?
 * → A live dependency graph: Mastermind's steps appear as nodes, Workhorse
 *   lights them up as it works, every Devil's Advocate review and fix is
 *   appended as new nodes, and the whole history can be scrubbed and replayed.
 *   The graph is a pure function of the event stream (lib/graph.ts).
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Background, Controls, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { buildGraph } from '../lib/graph';
import type { StreamEvent } from '../types';
import { toFlowEdges, toFlowNodes, wrapLayout } from './taskGraph/layout';
import { STATUS_LABEL } from './taskGraph/styles';
import { TaskNode } from './taskGraph/TaskNode';

const nodeTypes = { task: TaskNode };

/** Extra room on the right so the zoom controls never cover a card. */
const FIT_PADDING = { top: '16px', bottom: '16px', left: '16px', right: '52px' } as const;

interface TaskGraphProps {
  events: StreamEvent[];
  /** Show the graph as it was after this event index. */
  upTo: number;
  reducedMotion: boolean;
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
    () => wrapLayout(graph.nodes, { width: size.width, height: size.height }),
    [graph.nodes, size.width, size.height],
  );

  const nodes = useMemo(
    () => toFlowNodes(graph.nodes, layout.positions, { upTo, reducedMotion }),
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
