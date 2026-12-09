import type { Step } from '../schemas/plan.js';
import type { Issue } from '../types.js';

export interface GraphReport {
  issues: Issue[];
  /** Topological order of step ids (empty when the graph has a cycle). */
  order: string[];
  /** Steps grouped by dependency depth; steps in the same level can run in parallel. */
  levels: string[][];
}

const issue = (code: string, message: string): Issue => ({
  code,
  check: 'graph',
  section: 'graph',
  severity: 'error',
  message,
});

/** Duplicate ids, self-dependencies and references to steps that do not exist. */
function referenceIssues(steps: Step[]): Issue[] {
  const issues: Issue[] = [];
  const ids = new Set<string>();
  for (const step of steps) {
    if (ids.has(step.id))
      issues.push(issue('graph.duplicate_id', `Duplicate step id "${step.id}".`));
    ids.add(step.id);
  }
  for (const step of steps) {
    for (const dep of step.dependsOn) {
      if (dep === step.id) {
        issues.push(issue('graph.self_dependency', `Step "${step.id}" depends on itself.`));
      } else if (!ids.has(dep)) {
        issues.push(
          issue('graph.unknown_reference', `Step "${step.id}" depends on unknown step "${dep}".`),
        );
      }
    }
  }
  return issues;
}

/** Kahn's algorithm: groups step ids into levels whose dependencies are all done. */
function topologicalLevels(steps: Step[]): string[][] {
  const indegree = new Map(steps.map((s) => [s.id, new Set(s.dependsOn).size]));
  const dependents = new Map<string, string[]>(steps.map((s) => [s.id, []]));
  for (const step of steps) {
    for (const dep of new Set(step.dependsOn)) dependents.get(dep)!.push(step.id);
  }
  const levels: string[][] = [];
  let frontier = steps.filter((s) => indegree.get(s.id) === 0).map((s) => s.id);
  while (frontier.length > 0) {
    levels.push(frontier);
    const next: string[] = [];
    for (const child of frontier.flatMap((id) => dependents.get(id)!)) {
      const remaining = indegree.get(child)! - 1;
      indegree.set(child, remaining);
      if (remaining === 0) next.push(child);
    }
    frontier = next;
  }
  return levels;
}

/**
 * Validates Mastermind's dependency graph: unique ids, no self or unknown
 * references, no cycles. Uses Kahn's algorithm, which also yields the
 * execution order and the parallel levels used by the orchestrator.
 */
export function validateGraph(steps: Step[]): GraphReport {
  const issues = referenceIssues(steps);
  if (issues.length > 0) return { issues, order: [], levels: [] };

  const levels = topologicalLevels(steps);
  const order = levels.flat();
  if (order.length !== steps.length) {
    const stuck = steps.filter((s) => !order.includes(s.id)).map((s) => s.id);
    return {
      issues: [issue('graph.cycle', `Dependency cycle between steps: ${stuck.join(', ')}.`)],
      order: [],
      levels: [],
    };
  }
  return { issues, order, levels };
}
