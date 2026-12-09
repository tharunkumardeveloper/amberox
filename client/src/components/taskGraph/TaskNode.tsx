import { memo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { AgentIcon } from '../AgentIcon';
import { NODE_HEIGHT, NODE_WIDTH, type GraphNode } from '../../lib/graph';
import { SECTION_LABEL } from '../../lib/format';
import { KIND_ACCENT, KIND_AGENT, STATUS_CLASS, STATUS_DOT, STATUS_LABEL } from './styles';

export type FlowNodeData = GraphNode & { isNew: boolean } & Record<string, unknown>;
export type FlowNode = Node<FlowNodeData, 'task'>;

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

function StatusRow({ data }: { data: FlowNodeData }) {
  const pulse = data.status === 'working' ? 'motion-safe:animate-pulse' : '';
  return (
    <div className="flex items-center gap-1">
      <span
        className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[data.status]} ${pulse}`}
        aria-hidden="true"
      />
      <span className="text-[10px] text-stone-300">{STATUS_LABEL[data.status]}</span>
      {data.section ? (
        <span className="ml-auto truncate text-[10px] text-stone-400">
          {SECTION_LABEL[data.section]}
        </span>
      ) : null}
    </div>
  );
}

/** One task card in the graph (fixed 190×70 so the layout grid stays tight). */
export const TaskNode = memo(function TaskNode({ data }: NodeProps<FlowNode>) {
  const pop = data.isNew ? 'motion-node-pop' : '';
  return (
    <div
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
      className={`flex flex-col justify-between rounded-xl border bg-stone-900/95 px-2.5 py-2 ${STATUS_CLASS[data.status]} ${pop}`}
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
      <StatusRow data={data} />
    </div>
  );
});
