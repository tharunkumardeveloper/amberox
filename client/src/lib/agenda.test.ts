import { describe, expect, it } from 'vitest';
import { buildAgendaMessage, whatsappLink } from './whatsapp';

describe('WhatsApp agenda', () => {
  it('lists the schedule in time order with the event name and city', () => {
    const msg = buildAgendaMessage(
      { eventType: 'Tech fest', date: '2027-01-08', budget: 50000, guests: 200, city: 'Chennai' },
      [
        { time_start: '12:00', time_end: '13:00', activity: 'Lunch', owner: 'Caterer' },
        { time_start: '09:00', time_end: '10:00', activity: 'Welcome', owner: 'Host' },
      ],
    );
    expect(msg).toContain('*Tech fest*');
    expect(msg).toContain('Chennai');
    expect(msg.indexOf('Welcome')).toBeLessThan(msg.indexOf('Lunch'));
    expect(whatsappLink(msg)).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });
});
