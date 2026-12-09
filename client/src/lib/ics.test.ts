import { describe, expect, it } from 'vitest';
import { buildIcs, escapeIcsText, foldIcsLine } from './ics';
import { PLAN } from './fixtures';

describe('ics', () => {
  it('builds a CRLF calendar with one VEVENT per schedule slot plus the event', () => {
    const ics = buildIcs(PLAN, new Date('2026-12-09T05:00:00Z'));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '').includes('\n')).toBe(false);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(PLAN.schedule.length + 1);
    expect(ics).toContain('DTSTART:20261220T090000');
    expect(ics).toContain('LOCATION:Chennai\\, TN');
  });

  it('escapes special characters and folds long lines at 75 octets', () => {
    expect(escapeIcsText(String.raw`a,b;c\d` + '\n')).toBe(String.raw`a\,b\;c\\d\n`);
    const folded = foldIcsLine(`DESCRIPTION:${'₹'.repeat(40)}`);
    for (const line of folded.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(
      folded
        .split('\r\n')
        .slice(1)
        .every((l) => l.startsWith(' ')),
    ).toBe(true);
  });
});
