/**
 * Half-hour time slots from 08:00 to 23:00 for booking start/end dropdowns.
 */
export const TIME_SLOTS = Array.from({ length: 31 }, (_, i) => {
  const totalMinutes = 8 * 60 + i * 30;
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const minutes = String(totalMinutes % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
});

/**
 * Check whether two time ranges overlap.
 * Bookings with null/empty start or end times are treated as full-day.
 *
 * @param {string | null | undefined} startA
 * @param {string | null | undefined} endA
 * @param {string | null | undefined} startB
 * @param {string | null | undefined} endB
 * @returns {boolean}
 */
export function timesOverlap(startA, endA, startB, endB) {
  if (!startA || !endA || !startB || !endB) {
    return true;
  }
  return startA < endB && endA > startB;
}

/**
 * Parse a YYYY-MM-DD string into a UTC Date at midnight.
 *
 * @param {string} dateStr
 * @returns {Date}
 */
function parseUtcDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/**
 * Format a UTC Date as YYYY-MM-DD.
 *
 * @param {Date} date
 * @returns {string}
 */
function formatUtcDate(date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Validate an optional booking info URL (must be relative '/' or 'https://').
 *
 * @param {string | null | undefined} url
 * @returns {boolean}
 */
export function isValidBookingUrl(url) {
  if (!url) return true;
  return url.startsWith('/') || url.startsWith('https://');
}

/**
 * Get the 1-based week-of-month index (1..5) for a UTC Date.
 *
 * @param {Date} dateObj
 * @returns {number}
 */
export function getWeekOfMonth(dateObj) {
  return Math.floor((dateObj.getUTCDate() - 1) / 7) + 1;
}

/**
 * Expand single and weekly/monthly recurring booking rows into dated entries within [startDateStr, endDateStr].
 *
 * @param {Array<object>} rows
 * @param {string} startDateStr - Inclusive range start (YYYY-MM-DD)
 * @param {string} endDateStr - Inclusive range end (YYYY-MM-DD)
 * @returns {Array<{id: number, date: string, start_time: string | null, end_time: string | null, name: string, status: string, is_recurring: number, week_of_month: number | null, url: string | null}>}
 */
export function expandBookingsForRange(rows, startDateStr, endDateStr) {
  const entries = [];

  for (const row of rows) {
    if (!row.is_recurring) {
      if (row.date >= startDateStr && row.date <= endDateStr) {
        entries.push({
          id: row.id,
          date: row.date,
          start_time: row.start_time ?? null,
          end_time: row.end_time ?? null,
          name: row.name,
          status: row.status,
          is_recurring: 0,
          week_of_month: null,
          url: row.url ?? null,
        });
      }
      continue;
    }

    const effectiveStart = row.date > startDateStr ? row.date : startDateStr;
    const rowEnd = row.end_date || endDateStr;
    const effectiveEnd = rowEnd < endDateStr ? rowEnd : endDateStr;

    if (effectiveStart > effectiveEnd) {
      continue;
    }

    const cursor = parseUtcDate(effectiveStart);
    const end = parseUtcDate(effectiveEnd);
    const offset = (row.day_of_week - cursor.getUTCDay() + 7) % 7;
    cursor.setUTCDate(cursor.getUTCDate() + offset);

    while (cursor <= end) {
      if (row.week_of_month == null || getWeekOfMonth(cursor) === Number(row.week_of_month)) {
        entries.push({
          id: row.id,
          date: formatUtcDate(cursor),
          start_time: row.start_time ?? null,
          end_time: row.end_time ?? null,
          name: row.name,
          status: row.status,
          is_recurring: 1,
          week_of_month: row.week_of_month ?? null,
          url: row.url ?? null,
        });
      }
      cursor.setUTCDate(cursor.getUTCDate() + 7);
    }
  }

  entries.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? -1 : 1;
    }
    if (a.start_time === b.start_time) return 0;
    if (!a.start_time) return -1;
    if (!b.start_time) return 1;
    return a.start_time < b.start_time ? -1 : 1;
  });

  return entries;
}
