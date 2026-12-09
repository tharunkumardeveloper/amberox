import { useEffect, useRef, useState } from 'react';

/**
 * Keeps a scroll container pinned to the newest item unless the reader has
 * scrolled up; then reports that new items arrived (for a "New messages" pill).
 */
export function useStickyScroll(total: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [seen, setSeen] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (el && atBottom) el.scrollTop = el.scrollHeight;
  }, [total, atBottom]);

  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    if (bottom || atBottom) setSeen(total);
    setAtBottom(bottom);
  };
  const jumpToLatest = () => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
    setAtBottom(true);
    setSeen(total);
  };
  return { ref, onScroll, jumpToLatest, hasNew: !atBottom && total > seen };
}
