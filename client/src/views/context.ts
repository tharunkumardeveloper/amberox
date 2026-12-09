import type { AppController, useChatActions } from '../hooks/useAppController';
import type { useLayoutState } from '../hooks/useLayoutState';

/** Everything the app's views need: the controller, chat actions and layout state. */
export interface ViewContext {
  app: AppController;
  chat: ReturnType<typeof useChatActions>;
  layout: ReturnType<typeof useLayoutState>;
  isDesktop: boolean;
  draft: string;
  setDraft: (draft: string) => void;
}

/** Opens the brief sheet on phones (on desktop the brief is always on screen). */
export const openBrief = (ctx: ViewContext) => () => {
  if (!ctx.isDesktop) ctx.layout.setSheetOpen(true);
};
