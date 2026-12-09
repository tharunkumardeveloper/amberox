import type { AgentName, Section } from '../types';

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/** Formats a rupee amount, e.g. 50000 → "₹50,000". */
export function formatINR(amount: number): string {
  return inr.format(Math.round(amount));
}

/** Formats "2026-12-20" as "Sun, 20 Dec 2026" without timezone drift. */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "HH:MM" → minutes after midnight (NaN when malformed). */
export function toMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  return match ? Number(match[1]) * 60 + Number(match[2]) : Number.NaN;
}

/** Formats a duration in milliseconds as "12.4s" or "1m 05s". */
export function formatDuration(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

/** Days before the event encoded in a "T-14d" label (0 when unknown). */
export function dueDays(due: string): number {
  const match = /T-(\d+)d/i.exec(due);
  return match ? Number(match[1]) : 0;
}

/** Human label for a "T-Nd" due value. */
export function dueLabel(due: string): string {
  const days = dueDays(due);
  if (days === 0) return 'Event day';
  if (days === 1) return '1 day before';
  return `${days} days before`;
}

/** Today's date as YYYY-MM-DD in India Standard Time (matches the server rule). */
export function todayIst(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const AGENT_LABEL: Record<AgentName, string> = {
  mastermind: 'Mastermind',
  workhorse: 'Workhorse',
  devils_advocate: "Devil's Advocate",
  system: 'System',
};

export const SECTION_LABEL: Record<Section, string> = {
  schedule: 'Schedule',
  budget: 'Budget',
  checklist: 'Checklist',
};

/** Small, stable string hash (FNV-1a) used for localStorage keys. */
export function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
