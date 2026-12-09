import type { NodeKind, NodeStatus } from '../../lib/graph';
import type { AgentName } from '../../types';

export const STATUS_CLASS: Record<NodeStatus, string> = {
  pending: 'border-dashed border-stone-600 text-stone-300',
  working: 'border-sky-400 text-stone-100 shadow-[0_0_24px_-6px_rgba(56,189,248,0.7)]',
  done: 'border-emerald-400/70 text-stone-100',
  rejected: 'border-rose-400 text-stone-100 shadow-[0_0_24px_-8px_rgba(251,113,133,0.8)]',
  fixed: 'border-emerald-400 text-stone-100',
  attention: 'border-amber-400 text-stone-100',
};

export const STATUS_DOT: Record<NodeStatus, string> = {
  pending: 'bg-stone-500',
  working: 'bg-sky-400',
  done: 'bg-emerald-400',
  rejected: 'bg-rose-400',
  fixed: 'bg-emerald-400',
  attention: 'bg-amber-400',
};

export const STATUS_LABEL: Record<NodeStatus, string> = {
  pending: 'Queued',
  working: 'Working',
  done: 'Done',
  rejected: 'Sent back',
  fixed: 'Fixed',
  attention: 'Needs attention',
};

export const KIND_AGENT: Record<NodeKind, AgentName> = {
  brief: 'system',
  mastermind: 'mastermind',
  step: 'workhorse',
  review: 'devils_advocate',
  fix: 'workhorse',
  final: 'system',
};

export const KIND_ACCENT: Record<NodeKind, string> = {
  brief: 'text-stone-300',
  mastermind: 'text-amber-400',
  step: 'text-sky-400',
  review: 'text-rose-400',
  fix: 'text-emerald-400',
  final: 'text-amber-300',
};

export const EDGE_COLOR = {
  flow: '#78716c',
  active: '#38bdf8',
  sendback: '#fb7185',
  pending: '#57534e',
} as const;
