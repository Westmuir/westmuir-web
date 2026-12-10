// src/helpers/formatters.js

/**
 * Format a YYYY-MM-DD date in UK style (e.g., "Thu 10 Dec").
 */
export function formatUkDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

/**
 * Get today's YYYY-MM-DD in Europe/London.
 */
export function getLondonToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getUkToday() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const v = t => parts.find(p => p.type === t).value;
  return `${v('year')}-${v('month')}-${v('day')}`;
}

/**
 * Shift an ISO date (YYYY-MM-DD) by N days.
 * Positive N moves forward, negative N moves back.
 * Pure UTC arithmetic — no DST, no timezone drift.
 */
export function shiftIsoDate(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Format a booking's time range for display.
 */
export function formatTimeRange(startTime, endTime) {
  if (startTime && endTime) return `${startTime}–${endTime}`;
  if (startTime) return `${startTime}`;
  return 'All day';
}

/**
 * Format a recurring badge label (e.g. "↻ Weekly" or "↻ Monthly (1st Thursday)").
 */
export function formatRecurringBadge(ev) {
  if (!ev.is_recurring) return '';
  if (!ev.week_of_month) return '<span class="booking-badge">↻ Weekly</span>';
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const ordinals = ['', '1st', '2nd', '3rd', '4th', '5th'];
  const dayIdx = ev.day_of_week ?? new Date(ev.date).getUTCDay();
  const ord = ordinals[ev.week_of_month] || `${ev.week_of_month}th`;
  return `<span class="booking-badge">↻ Monthly (${ord} ${days[dayIdx]})</span>`;
}
