import { lazy, Suspense } from 'react';
import { AgentTimeline } from './AgentTimeline';
import { GraphReplay } from './GraphReplay';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useReplay } from '../hooks/useReplay';
import type { StreamEvent } from '../types';

const TaskGraph = lazy(() => import('./TaskGraph'));

interface MissionControlProps {
  events: StreamEvent[];
  running: boolean;
}

/** Timeline + growing task graph + replay scrubber, sharing one replay position. */
export function MissionControl({ events, running }: MissionControlProps) {
  const reducedMotion = usePrefersReducedMotion();
  const replay = useReplay(events.length);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <AgentTimeline
          events={events}
          running={running}
          highlight={replay.follow ? undefined : replay.position}
        />
      </div>
      <section className="card p-4 lg:col-span-7" aria-labelledby="graph-title">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="graph-title" className="font-semibold">
            Task graph
          </h2>
          <Legend />
        </div>
        <Suspense fallback={<div className="skeleton h-[24rem] w-full sm:h-[28rem]" />}>
          <TaskGraph events={events} upTo={replay.position} reducedMotion={reducedMotion} />
        </Suspense>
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
    </div>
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
    <ul className="flex flex-wrap gap-3 text-xs text-stone-400" aria-label="Graph legend">
      {items.map(([cls, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded border-2 ${cls}`} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}
