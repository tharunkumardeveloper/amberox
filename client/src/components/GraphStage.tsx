import { lazy, Suspense } from 'react';
import { GraphReplay } from './GraphReplay';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useReplay } from '../hooks/useReplay';
import type { StreamEvent } from '../types';

const TaskGraph = lazy(() => import('./TaskGraph'));

interface GraphStageProps {
  events: StreamEvent[];
  running: boolean;
  /** Height classes for the canvas area (it fills its parent by default). */
  className?: string;
}

/** Growing task graph + legend + replay scrubber, sharing one replay position. */
export function GraphStage({ events, running, className = 'min-h-0 flex-1' }: GraphStageProps) {
  const reducedMotion = usePrefersReducedMotion();
  const replay = useReplay(events.length);
  return (
    <section className={`flex flex-col gap-2 ${className}`} aria-labelledby="graph-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="graph-title" className="text-sm font-semibold">
          Task graph
        </h3>
        <Legend />
      </div>
      <div className="min-h-0 flex-1">
        <Suspense fallback={<div className="skeleton h-full min-h-[11rem] w-full" />}>
          <TaskGraph events={events} upTo={replay.position} reducedMotion={reducedMotion} />
        </Suspense>
      </div>
      <GraphReplay
        events={events}
        position={replay.position}
        follow={replay.follow}
        playing={replay.playing}
        speed={replay.speed}
        running={running}
        onSeek={replay.seek}
        onPlay={replay.play}
        onPause={replay.pause}
        onLive={replay.goLive}
        onSpeed={replay.cycleSpeed}
      />
    </section>
  );
}

function Legend() {
  const items = [
    ['border-dashed border-stone-500', 'Queued'],
    ['border-sky-400', 'Working'],
    ['border-emerald-400', 'Done / fixed'],
    ['border-rose-400', 'Sent back'],
  ] as const;
  return (
    <ul className="flex flex-wrap gap-3 text-[11px] text-stone-400" aria-label="Graph legend">
      {items.map(([cls, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded border-2 ${cls}`} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}
