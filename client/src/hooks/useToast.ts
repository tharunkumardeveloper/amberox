import { useCallback, useEffect, useRef, useState } from 'react';

/** A short-lived status message (announced politely to screen readers by the caller). */
export function useToast(durationMs = 4000) {
  const [toast, setToast] = useState('');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const say = useCallback(
    (message: string) => {
      setToast(message);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setToast(''), durationMs);
    },
    [durationMs],
  );
  return { toast, say };
}
