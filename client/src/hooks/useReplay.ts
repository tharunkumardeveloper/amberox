import { useCallback, useEffect, useState } from 'react';

export type ReplaySpeed = 1 | 2 | 4;

const STEP_MS = 900;
const NEXT_SPEED: Record<ReplaySpeed, ReplaySpeed> = { 1: 2, 2: 4, 4: 1 };

interface Playback {
  isPlaying: boolean;
  speed: ReplaySpeed;
  last: number;
  setIndex: (update: (i: number) => number) => void;
}

/** Advances the position on a timer while playing. */
function usePlayback({ isPlaying, speed, last, setIndex }: Playback) {
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => setIndex((i) => Math.min(i + 1, last)), STEP_MS / speed);
    return () => clearInterval(timer);
  }, [isPlaying, speed, last, setIndex]);
}

/**
 * Playback state for the graph replay scrubber. In "live" mode the position
 * follows the newest event; seeking or pressing play detaches from live.
 */
export function useReplay(length: number) {
  const [index, setIndex] = useState(0);
  const [follow, setFollow] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);

  const last = Math.max(0, length - 1);
  const position = follow ? last : Math.min(index, last);
  // Playback stops by itself once it reaches the newest event.
  const isPlaying = playing && !follow && position < last;

  usePlayback({ isPlaying, speed, last, setIndex });

  const seek = useCallback(
    (next: number) => {
      setPlaying(false);
      setIndex(next);
      setFollow(next >= last);
    },
    [last],
  );

  const play = useCallback(() => {
    setFollow(false);
    setIndex((i) => (i >= last || follow ? 0 : i));
    setPlaying(true);
  }, [last, follow]);

  const pause = useCallback(() => setPlaying(false), []);
  const goLive = useCallback(() => {
    setPlaying(false);
    setFollow(true);
  }, []);
  const cycleSpeed = useCallback(() => setSpeed((s) => NEXT_SPEED[s]), []);

  return { position, follow, playing: isPlaying, speed, seek, play, pause, goLive, cycleSpeed };
}
