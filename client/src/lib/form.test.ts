import { describe, expect, it } from 'vitest';
import { formToDraft, visibleErrors } from './brief';
import { EMPTY_FORM, exampleForm, inputToForm, validateForm, type FormValues } from './example';

const TODAY = '2026-12-09';
const form = (patch: Partial<FormValues>): FormValues => ({ ...EMPTY_FORM, ...patch });
const valid = form({ eventType: 'Workshop', date: '2026-12-20', budget: '20000', guests: '60' });

describe('validateForm (mirrors the server schema)', () => {
  it('accepts a minimal brief and drops empty optional fields', () => {
    const { input, errors } = validateForm(valid, TODAY);
    expect(errors).toEqual({});
    expect(input).toEqual({ eventType: 'Workshop', date: '2026-12-20', budget: 20000, guests: 60 });
  });

  it('flags every required field on an empty form', () => {
    const { input, errors } = validateForm(EMPTY_FORM, TODAY);
    expect(input).toBeUndefined();
    expect(Object.keys(errors).sort()).toEqual(['budget', 'date', 'eventType', 'guests']);
  });

  it.each([
    ['date', { date: '2026-12-01' }, 'today or later'],
    ['budget', { budget: '0' }, 'above ₹0'],
    ['budget', { budget: '200000000' }, '10 crore'],
    ['guests', { guests: '2.5' }, 'whole number'],
    ['guests', { guests: '9000' }, 'whole number'],
    ['endTime', { startTime: '18:00', endTime: '09:00' }, 'after the start'],
    ['city', { city: 'x'.repeat(61) }, 'under 60'],
  ] as const)('rejects a bad %s', (field, patch, message) => {
    const { errors } = validateForm({ ...valid, ...patch }, TODAY);
    expect(errors[field]).toContain(message);
  });

  it('round-trips through inputToForm', () => {
    const { input } = validateForm(exampleForm(), TODAY);
    expect(input).toBeDefined();
    expect(validateForm(inputToForm(input!), TODAY).input).toEqual(input);
  });
});

describe('formToDraft (what the concierge sees)', () => {
  it('sends only well-formed values', () => {
    const draft = formToDraft(
      form({
        eventType: ' Fest ',
        budget: 'abc',
        guests: '1.5',
        date: '2026-1',
        startTime: '09:00',
        endTime: '00:00',
      }),
    );
    expect(draft).toEqual({ eventType: 'Fest', startTime: '09:00', endTime: '23:59' });
  });

  it('rounds budgets and keeps whole-number guests', () => {
    expect(formToDraft(form({ budget: '1234.6', guests: '40' }))).toEqual({
      budget: 1235,
      guests: 40,
    });
  });
});

describe('visibleErrors', () => {
  it('hides errors on empty fields and adds server errors', () => {
    const values = form({ budget: '0' });
    const shown = visibleErrors(values, validateForm(values, TODAY).errors, { city: ['Too long'] });
    expect(shown).toEqual({ budget: 'Budget must be above ₹0.', city: 'Too long' });
  });
});
