import type { Section, StreamEvent } from '../types';

export type NodeKind = 'brief' | 'mastermind' | 'step' | 'review' | 'fix' | 'final';
export type NodeStatus = 'pending' | 'working' | 'done' | 'rejected' | 'fixed' | 'attention';

export interface GraphNode {
  id: string;
  kind: NodeKind;
  title: string;
  subtitle: string;
  status: NodeStatus;
  section?: Section;
  /** Index of the event that created this node, so the UI can highlight new arrivals. */
  bornAt: number;
  x: number;
  y: number;
}

export type EdgeKind = 'flow' | 'sendback' | 'pending';

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  /** flow = dependency, sendback = review sent work back, pending = waiting on the final plan. */
  kind: EdgeKind;
  /** True while the target node is still being worked on. */
  active: boolean;
}

export interface GraphState {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** A stream event before the server stamps `seq` and `t` (distributive Omit). */
export type NewEvent = StreamEvent extends infer E
  ? E extends StreamEvent
    ? Omit<E, 'seq' | 't'>
    : never
  : never;

/** Rendered node size (px); the layout grid is derived from it. */
export const NODE_WIDTH = 190;
export const NODE_HEIGHT = 70;
export const COLUMN_WIDTH = NODE_WIDTH + 44;
export const ROW_HEIGHT = NODE_HEIGHT + 16;

export type DraftNode = Omit<GraphNode, 'x' | 'y'> & { col: number };

export type EventOf<T extends StreamEvent['type']> = Extract<StreamEvent, { type: T }>;
