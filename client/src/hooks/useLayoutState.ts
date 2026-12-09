import { useState } from 'react';
import type { MobileView } from '../components/MobileChrome';
import type { PlanRunState } from './usePlanRun';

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
    if (state.status === 'running') {
      setView('live');
      setChatCollapsed(false);
      setAnnouncement('Run started. Showing the live view.');
    } else if (state.status === 'done') {
      setView('plan');
      setChatCollapsed(true);
      setAnnouncement('Plan ready. Showing the plan.');
    } else if (state.status === 'error') {
      setView(state.fieldErrors ? 'chat' : 'live');
      if (state.fieldErrors) setSheetOpen(true);
      setAnnouncement('The run stopped. See the error details.');
    }
  }

  return { view, setView, sheetOpen, setSheetOpen, chatCollapsed, setChatCollapsed, announcement };
}
