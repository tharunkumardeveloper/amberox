import { useState } from 'react';
import type { MobileView } from '../components/MobileChrome';
import type { PlanRunState } from './usePlanRun';

interface Transition {
  view: MobileView;
  collapsed?: boolean;
  openSheet?: boolean;
  announcement: string;
}

/** Where the screen goes when the run reaches a new status (null: stay put). */
function transitionFor(state: PlanRunState): Transition | null {
  if (state.status === 'running') {
    return { view: 'live', collapsed: false, announcement: 'Run started. Showing the live view.' };
  }
  if (state.status === 'done') {
    return { view: 'plan', collapsed: true, announcement: 'Plan ready. Showing the plan.' };
  }
  if (state.status !== 'error') return null;
  const announcement = 'The run stopped. See the error details.';
  return state.fieldErrors
    ? { view: 'chat', openSheet: true, announcement }
    : { view: 'live', announcement };
}

/**
 * Screen state that follows the run: on mobile, switch to the live view while
 * the trio works and to the plan when it is done; on desktop, fold the chat
 * away once the plan is ready so the plan gets the whole stage.
 */
export function useLayoutState(state: PlanRunState) {
  const [view, setView] = useState<MobileView>('chat');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [seen, setSeen] = useState(state.status);

  // Adjusting state during render when the run status changes (React's
  // recommended alternative to an effect for derived transitions).
  if (seen !== state.status) {
    setSeen(state.status);
    const next = transitionFor(state);
    if (next) {
      setView(next.view);
      if (next.collapsed !== undefined) setChatCollapsed(next.collapsed);
      if (next.openSheet) setSheetOpen(true);
      setAnnouncement(next.announcement);
    }
  }

  return { view, setView, sheetOpen, setSheetOpen, chatCollapsed, setChatCollapsed, announcement };
}
