# Accessibility (WCAG 2.1 AA)

- **Automated:** [axe-core tests](../client/src/a11y.test.tsx) scan the landing screen, the brief with errors and **every plan tab** (Schedule, Budget, Checklist, Stress test, Day-of, Audit trail, Graph) in CI, with a negative control proving the scan catches violations. Lighthouse accessibility: 100 (last run, mobile and desktop).
- **Keyboard:** tabs follow the ARIA tab pattern with arrow keys; the saved-plans dialog is a native `<dialog>`; visible `:focus-visible` rings; nothing needs a mouse (the graph has a screen-reader list version).
- **Screen readers:** the conversation is `role="log"` + `aria-live="polite"`; run progress and edit results are announced through `role="status"`; every field has a `<label>` and errors are linked with `aria-describedby`; decorative icons are `aria-hidden` and every icon button has a text label.
- **Visual:** text contrast ≥ 4.5:1 on the dark theme; colour is never the only signal (✓ / ✕ and words accompany every state); `prefers-reduced-motion` turns off animation.
- **Layout:** works from 360 px phones to desktop: the agent trio stays visible, plan actions are a floating bar on phones, and touch targets are ≥ 44 px.
