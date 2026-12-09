import { dueLabel, formatDate, formatINR } from './format';
import type { PlanResult } from '../types';

const section = (title: string, rows: string[]) => ['', title, ...rows];

function headerLines(plan: PlanResult): string[] {
  const { input } = plan;
  const where = input.city ? ' · ' + input.city : '';
  return [
    'AMBEROX PLAN: ' + input.eventType,
    `${formatDate(input.date)} · ${input.guests} guests · Budget ${formatINR(input.budget)}${where}`,
    plan.verified ? 'Status: Verified ✓ (all checks passed)' : 'Status: Needs attention',
    '',
    plan.summary,
  ];
}

/** Renders a plan as plain text for the clipboard (readable in chat apps and email). */
export function planToText(plan: PlanResult): string {
  const total = plan.budget.reduce((sum, item) => sum + item.amount, 0);
  const lines = [
    ...headerLines(plan),
    ...section(
      'SCHEDULE',
      plan.schedule.map((s) => `  ${s.time_start}–${s.time_end}  ${s.activity} (${s.owner})`),
    ),
    ...section(
      `BUDGET (${formatINR(total)} of ${formatINR(plan.input.budget)})`,
      plan.budget.map(
        (b) => `  ${b.category}: ${formatINR(b.amount)}` + (b.notes ? ' · ' + b.notes : ''),
      ),
    ),
    ...section(
      'CHECKLIST',
      plan.checklist.map((c) => `  [ ] ${c.task} · ${dueLabel(c.due)} · ${c.priority}`),
    ),
  ];
  if (plan.risks.length > 0) {
    lines.push(
      ...section(
        'RISKS',
        plan.risks.map((r) => `  (${r.severity}) ${r.issue} → ${r.suggestion}`),
      ),
    );
  }
  lines.push('', 'Planned by the Amberox agent trio.');
  return lines.join('\n');
}
