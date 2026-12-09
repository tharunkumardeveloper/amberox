import { GraphBuilder } from './graphBuilder';
import {
  COLUMN_WIDTH,
  ROW_HEIGHT,
  type DraftNode,
  type GraphNode,
  type GraphState,
} from './graphTypes';
import type { StreamEvent } from '../types';

export * from './graphTypes';
export { eventsFromPlan } from './planEvents';

/** Layered layout: x by column, rows centred vertically within each column. */
function layout(nodes: DraftNode[]): GraphNode[] {
  const columns = new Map<number, string[]>();
  for (const node of nodes) columns.set(node.col, [...(columns.get(node.col) ?? []), node.id]);
  return nodes.map(({ col, ...rest }) => {
    const column = columns.get(col) ?? [rest.id];
    const row = column.indexOf(rest.id);
    return { ...rest, x: col * COLUMN_WIDTH, y: (row - (column.length - 1) / 2) * ROW_HEIGHT };
  });
}

/**
 * Rebuilds the task graph as it looked after `events[0..upTo]` (inclusive).
 * Pure and deterministic: the live view, the replay scrubber and saved plans
 * all call this, so "the graph growing over time" is just a slider over upTo.
 *
 * Connectivity guarantee (tested for every prefix of a run): every node except
 * the brief has an incoming edge and every node except the final plan has an
 * outgoing edge. A "Final plan" node is present from the first event, and the
 * current frontier always flows into it, so nothing ever dangles mid-run.
 */
export function buildGraph(events: StreamEvent[], upTo: number = events.length - 1): GraphState {
  const builder = new GraphBuilder();
  events.slice(0, Math.min(upTo, events.length - 1) + 1).forEach((e, i) => builder.apply(e, i));
  builder.closeFinal();
  const positioned = layout([...builder.nodes.values()]);
  const working = new Set(positioned.filter((n) => n.status === 'working').map((n) => n.id));
  return {
    nodes: positioned,
    edges: builder.edges.map((edge) => ({ ...edge, active: working.has(edge.target) })),
  };
}
