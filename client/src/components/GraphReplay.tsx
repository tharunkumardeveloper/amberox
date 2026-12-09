/*
 * How might we let people see *how* the plan was built, not just the result?
 * → A video-style scrubber over the event stream: drag, play at 1×/2×/4×, or
 *   jump back to live. The graph and the timeline both follow the scrubber.
 */
import { useId } from 'react';
import type { ReplaySpeed } from '../hooks/useReplay';
import type { StreamEvent } from '../types';

interface GraphReplayProps {
  events: StreamEvent[];
  position: number;
  follow: boolean;
  playing: boolean;
  speed: ReplaySpeed;
  running: boolean;
  onSeek: (index: number) => void;
  onPlay: () => void;
  onPause: () => void;
  onLive: () => void;
  onSpeed: () => void;
}

function PlayButton({
  playing,
  disabled,
  onPlay,
  onPause,
}: Pick<GraphReplayProps, 'playing' | 'onPlay' | 'onPause'> & { disabled: boolean }) {
  return (
    <button
      type="button"
      className="btn-ghost min-h-11 px-3 py-1.5 lg:min-h-9"
      onClick={playing ? onPause : onPlay}
      disabled={disabled}
      aria-label={playing ? 'Pause replay' : 'Replay how the graph grew'}
    >
      <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
      <span className="hidden sm:inline">{playing ? 'Pause' : 'Replay'}</span>
    </button>
  );
}

function LiveButton({
  follow,
  running,
  onLive,
}: Pick<GraphReplayProps, 'follow' | 'running' | 'onLive'>) {
  const tone = follow ? 'border border-emerald-400/50 text-emerald-300' : 'btn-ghost';
  return (
    <button
      type="button"
      className={`btn min-h-11 px-3 py-1.5 lg:min-h-9 ${tone}`}
      onClick={onLive}
      aria-pressed={follow}
    >
      {running ? <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" /> : null}
      {running ? 'Live' : 'Latest'}
    </button>
  );
}

/** "3/12 · +4.2s · message" under the slider. */
function Caption({ events, position }: Pick<GraphReplayProps, 'events' | 'position'>) {
  const current = events[position];
  const count = events.length ? `${position + 1}/${events.length}` : '0/0';
  const detail = current
    ? ` · +${(current.t / 1000).toFixed(1)}s · ${current.message}`
    : ' · waiting for agents';
  return (
    <p className="mt-1.5 truncate text-[11px] text-stone-400" aria-live="off">
      <span className="tabular-nums text-stone-300">{count}</span>
      {detail}
    </p>
  );
}

/** Replay controls for the growing task graph. */
export function GraphReplay(props: GraphReplayProps) {
  const { events, position, speed, onSeek, onSpeed } = props;
  const sliderId = useId();
  const current = events[position];
  const disabled = events.length < 2;
  const valueText = current
    ? `Step ${position + 1} of ${events.length}: ${current.message}`
    : 'No events';
  return (
    <div className="shrink-0 rounded-xl border border-stone-800 bg-stone-950/60 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <PlayButton {...props} disabled={disabled} />
        <button
          type="button"
          className="btn-ghost min-h-11 px-3 py-1.5 tabular-nums lg:min-h-9"
          onClick={onSpeed}
          aria-label={`Playback speed ${speed} times. Change speed`}
        >
          {speed}×
        </button>
        <label htmlFor={sliderId} className="sr-only">
          Graph timeline position
        </label>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={Math.max(0, events.length - 1)}
          value={position}
          onChange={(e) => onSeek(Number(e.target.value))}
          disabled={disabled}
          aria-valuetext={valueText}
          className="h-2 min-w-[8rem] flex-1 cursor-pointer accent-amber-400"
        />
        <LiveButton {...props} />
      </div>
      <Caption events={events} position={position} />
    </div>
  );
}
