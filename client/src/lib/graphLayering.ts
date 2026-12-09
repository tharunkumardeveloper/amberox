import type { Step } from '../types';

/** Longest dependency chain per step (roots 0); self-references, unknown ids and cycles are ignored. */
function stepDepths(steps: Step[]): Map<string, number> {
  const byId = new Map(steps.map((s) => [s.id, s]));
  const depth = new Map<string, number>();
  const visit = (id: string, trail: Set<string>): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    const step = byId.get(id);
    if (!step || trail.has(id)) return -1;
    trail.add(id);
    const parents = step.dependsOn.filter((d) => d !== id && byId.has(d));
    const value = Math.max(0, ...parents.map((d) => visit(d, trail) + 1));
    trail.delete(id);
    depth.set(id, value);
    return value;
  };
  steps.forEach((s) => visit(s.id, new Set()));
  return depth;
}

/**
 * Longest dependency chain length for every step (roots have depth 0), plus
 * the dependency list with self-references, unknown ids and cycle back-edges
 * removed, so every kept edge points strictly "forward" in the layout.
 */
export function stepLayering(steps: Step[]): {
  depth: Map<string, number>;
  deps: Map<string, string[]>;
} {
  const ids = new Set(steps.map((s) => s.id));
  const depth = stepDepths(steps);
  const deps = new Map<string, string[]>();
  for (const step of steps) {
    const own = depth.get(step.id) ?? 0;
    const forward = (d: string) => d !== step.id && ids.has(d) && (depth.get(d) ?? 0) < own;
    deps.set(step.id, [...new Set(step.dependsOn)].filter(forward));
  }
  return { depth, deps };
}
