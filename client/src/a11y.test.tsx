// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import fixture from '../../server/src/fixtures/example-run.json';
import App from './App';
import { BriefCard } from './components/brief/BriefCard';
import { PlanView } from './components/plan/PlanView';
import { EMPTY_FORM } from './lib/example';
import type { PlanResult, StreamEvent } from './types';

/**
 * Automated WCAG checks with axe-core on the real components: the landing
 * screen, the brief form showing validation errors, and every tab of a real
 * recorded plan. (Colour contrast needs a real browser, so it is covered by
 * Lighthouse instead: 100 on mobile and desktop.)
 */
async function violations(container: Element) {
  const result = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  return result.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
}

const events = fixture.events as unknown as StreamEvent[];
const plan = (events.find((e) => e.type === 'run_completed') as { result: PlanResult }).result;

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: query.includes('min-width'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  window.HTMLElement.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    constructor(readonly callback: ResizeObserverCallback) {}
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

describe('accessibility (axe-core)', () => {
  it('the harness really catches violations (negative control)', async () => {
    const { container } = render(
      <form>
        <input type="text" />
        <img src="x.png" />
      </form>,
    );
    const found = (await violations(container)).map((v) => v.split(':')[0]);
    expect(found).toEqual(expect.arrayContaining(['label', 'image-alt']));
  });

  it('landing screen: chat, brief card and header have no WCAG violations', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ emailEnabled: false, chatEnabled: true, model: 'x' })),
      ),
    );
    const { container } = render(<App />);
    await act(async () => {});
    expect(await violations(container)).toEqual([]);
    vi.unstubAllGlobals();
  });

  it('brief form with validation errors keeps errors linked to their fields', async () => {
    const { container } = render(
      <BriefCard
        values={{ ...EMPTY_FORM, eventType: 'Tech fest', budget: '-5' }}
        onChange={() => {}}
        onSubmit={() => {}}
        onRecorded={() => {}}
        serverErrors={{
          budget: ['Budget must be positive'],
          date: ['Date must be today or later'],
        }}
        flash={{ fields: [], key: 0 }}
      />,
    );
    expect(await violations(container)).toEqual([]);
  });

  it('every tab of a real verified plan has no WCAG violations', async () => {
    const { container, getByRole } = render(
      <PlanView
        plan={plan}
        events={events}
        cached
        recorded
        onRunLive={() => {}}
        emailEnabled
        onSave={async () => 'ok'}
        onEmail={async () => 'ok'}
        onNewPlan={() => {}}
        onReplan={() => {}}
        onEdited={() => {}}
      />,
    );
    for (const tab of ['Schedule', 'Budget', 'Checklist', 'Stress test', 'Day-of', 'Audit trail']) {
      fireEvent.click(getByRole('tab', { name: new RegExp(tab) }));
      expect({ tab, violations: await violations(container) }).toEqual({ tab, violations: [] });
    }
  });
});
