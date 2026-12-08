// src/routes/public-api.js
import { Hono } from 'hono';
import { getSessionRole } from '../helpers/auth.js';
import { html } from '../helpers/html.js';
import { expandBookingsForRange, getWeekOfMonth, isValidBookingUrl, timesOverlap } from '../helpers/schedule.js';

const publicApi = new Hono();

publicApi.get('/api/bookings', async c => {
  const db = c.env.village_hall;

  try {
    // Fetch both approved and tentative bookings
    const { results } = await db
      .prepare("SELECT * FROM bookings WHERE status IN ('approved', 'tentative') ORDER BY is_recurring DESC, date ASC")
      .all();

    if (!results || results.length === 0) {
      return c.html(html`<p class="no-bookings">No events scheduled at the moment.</p>`);
    }

    let booking_html = html`<ul class="bookings-list"></ul>`;

    results.forEach(b => {
      if (b.is_recurring) {
        const days = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

        booking_html += html`
          <li class="booking-item recurring status-${b.status}">
            <span class="booking-meta"><strong>Every ${days[b.day_of_week]}</strong> — ${b.name}</span>
            <span class="booking-badge"><span class="repeat-icon">↻</span> Weekly</span>
          </li>
        `;
      } else {
        // Include status-${b.status} so WebC can style tentative vs approved slots differently
        const label = b.status === 'tentative' ? '⏳ Hold' : '✅ Booked';
        booking_html += html`
          <li class="booking-item single status-${b.status}">
            <span class="booking-meta"><strong>${b.date}</strong> — ${b.name}</span>
            <span class="booking-badge">${label}</span>
          </li>
        `;
      }
    });

    booking_html += html`</ul>`;

    return c.html(booking_html, 200, { 'Cache-Control': 'no-cache' });
  } catch (error) {
    return c.html(html`<p class="error-text">⚠️ Unable to load bookings right now.</p>`, 500);
  }
});

publicApi.post('/api/book', async c => {
  try {
    const role = await getSessionRole(c);
    if (role !== 'admin') {
      return c.html(
        html`<p class="error-msg">
          Booking requests are managed by hall administrators. Please visit our
          <a href="/contact/">Contact page</a> to enquire about hall hire.
        </p>`,
        403,
      );
    }

    const db = c.env.village_hall;

    // 1. Parse the incoming standard HTML form data submitted via HTMX
    const formData = await c.req.formData();
    const date = formData.get('date');
    const name = formData.get('name')?.trim();
    const email = formData.get('email')?.trim();
    const startTime = formData.get('start_time')?.trim() || null;
    const endTime = formData.get('end_time')?.trim() || null;
    const url = formData.get('url')?.trim() || null;
    const turnstileToken = formData.get('cf-turnstile-response');

    const turnstileSecret = c.env.TURNSTILE_SECRET || '1x00000000000000000000000000000000AA';

    // 2. Simple server-side validation check
    if (!date || !name || !email) {
      return c.html(html`<p class="error-msg">⚠️ Missing required form fields. Please fill out all entries.</p>`);
    }

    if (startTime && endTime && startTime >= endTime) {
      return c.html(html`<p class="error-msg">⚠️ End time must be after start time.</p>`, 400);
    }

    if (!isValidBookingUrl(url)) {
      return c.html(html`<p class="error-msg">⚠️ Info URL must start with / or https://.</p>`, 400);
    }

    const verifyResult = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `secret=${turnstileSecret}&response=${turnstileToken}`,
    });

    const outcome = await verifyResult.json();
    if (!outcome.success) {
      return c.html(html`<p class="error-msg">⚠️ Security verification failed. Please try again.</p>`, 400);
    }

    // 3. Calculate the day of the week and week of month for the user's requested date
    const requestedDateObj = new Date(date);
    const requestedDayOfWeek = requestedDateObj.getUTCDay();
    const requestedWeekOfMonth = getWeekOfMonth(requestedDateObj);

    // 4. Scan for conflicting SINGLE bookings on that exact date
    const { results: singleBookings } = await db
      .prepare(
        "SELECT id, name, start_time, end_time FROM bookings WHERE date = ? AND status = 'approved' AND is_recurring = 0",
      )
      .bind(date)
      .all();

    // 5. Scan for conflicting RECURRING bookings that match this day of the week (and week_of_month if monthly)
    const { results: recurringBookings } = await db
      .prepare(
        `
    SELECT name, start_time, end_time FROM bookings
    WHERE is_recurring = 1
      AND status = 'approved'
      AND day_of_week = ?
      AND (week_of_month IS NULL OR week_of_month = ?)
      AND date <= ?
      AND (end_date IS NULL OR end_date >= ?)
  `,
      )
      .bind(requestedDayOfWeek, requestedWeekOfMonth, date, date)
      .all();

    const conflict = [...(singleBookings || []), ...(recurringBookings || [])].find(b =>
      timesOverlap(startTime, endTime, b.start_time, b.end_time),
    );

    // 6. Block submission if a time-overlapping conflict exists
    if (conflict) {
      const conflictName = conflict.name || 'another reservation';
      return c.html(html`
        <div
          class="booking-error-message"
          style="border: 2px solid #e53e3e; padding: 1rem; background: #fff5f5; border-radius: 6px;"
        >
          <h4 style="color: #c53030; margin-top:0;">🚫 Time Slot Unavailable</h4>
          <p>
            Sorry, <strong>${date}</strong>${startTime && endTime ? ` (${startTime}–${endTime})` : ''} is unavailable
            because it conflicts with an approved slot (${conflictName}).
          </p>
          <button class="btn-submit" onclick="window.location.reload()">Choose a Different Time</button>
        </div>
      `);
    }

    // 7. Insert the incoming booking safely using SQL parameterized variables (?)
    await db
      .prepare(
        "INSERT INTO bookings (date, name, email, status, start_time, end_time, url) VALUES (?, ?, ?, 'tentative', ?, ?, ?)",
      )
      .bind(date, name, email, startTime, endTime, url)
      .run();

    // 8. Return a clean confirmation message fragment back to the browser
    return c.html(html`
      <div
        class="booking-success-message"
        style="border: var(--border-size-2) solid var(--cyan-7); padding: var(--size-4); background: var(--surface-2); border-radius: var(--radius-2);"
      >
        <h4 style="color: var(--text-1); margin-top:0;">🎉 Request Logged Successfully!</h4>
        <p style="color: var(--text-2);">
          Thank you, <strong>${name}</strong>. Your hold for <strong>${date}</strong> has been saved.
        </p>
        <button class="btn-submit" onclick="window.location.reload()">Submit Another Request</button>
      </div>
    `);
  } catch (error) {
    console.error('Database insert failed:', error);

    return c.html(
      html`<p class="error-msg">⚠️ System Error: Unable to save your booking slot at this time. Please try again.</p>`,
      500,
    );
  }
});

publicApi.post('/api/submit-contact', async c => {
  try {
    const env = c.env;
    const formData = await c.req.formData();

    // 1. Grab the Turnstile token sent by htmx
    const turnstileToken = formData.get('cf-turnstile-response');
    const secretKey = env.TURNSTILE_SECRET;

    // 2. Validate the token against Cloudflare's verification endpoint
    const verifyResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: secretKey,
        response: turnstileToken,
      }),
    });

    const verifyResult = await verifyResponse.json();

    // 3. If Turnstile flags the submission as a bot, reject the request immediately
    if (!verifyResult.success) {
      return c.html(
        html`<p style="color: var(--red); padding: 1rem; border: 1px solid var(--red); border-radius: 0.5rem;">
          Security verification failed. Please refresh and try again.
        </p>`,
        403,
      );
    }

    // Parse the incoming standard URL-encoded form data sent by htmx
    const firstName = formData.get('first_name');
    const lastName = formData.get('last_name');
    const email = formData.get('email');
    const queryType = formData.get('query');
    const message = formData.get('message');

    const successHTML = html`
      <div id="contact-container" style="text-align: center; padding: var(--size-4) 0;">
        <h1 style="color: var(--primary, #000); margin-bottom: var(--size-2);">Thank You!</h1>
        <p>
          Thanks for reaching out, <strong>${firstName}</strong>. We've received your request regarding "${queryType}"
          and our team will be in touch with you soon.
        </p>
      </div>
    `;

    if (env.SEND_EMAIL && env.CONTACT_TO_ADDRESS) {
      const apiBody = JSON.stringify({
        sender: {
          name: 'Westmuir Contact Form',
          email: 'no-reply@westmuir.org.uk',
        },
        to: [
          {
            email: env.CONTACT_TO_ADDRESS,
            name: 'Site Administrator',
          },
        ],
        replyTo: {
          email: String(email),
          name: `${firstName} ${lastName}`,
        },
        subject: `New Contact Submission: ${queryType}`,
        htmlContent: html`
          <h3>New Message Received From Westmuir Website</h3>
          <p><strong>Name:</strong> ${firstName} ${lastName}</p>
          <p><strong>Email:</strong> ${email}</p>
          <p><strong>Query Type:</strong> ${queryType}</p>
          <p><strong>Message:</strong></p>
          <div style="padding: 1rem; background: #f4f4f5; border-left: 4px solid #71717a; white-space: pre-wrap;">
            ${message}
          </div>
        `,
      });

      const brevoResponse = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'api-key': env.BREVO_API_KEY,
        },
        body: apiBody,
      });

      if (!brevoResponse.ok) {
        const errorText = await brevoResponse.text();
        console.error('Brevo API Error Details:', errorText);
      }
    }

    return c.html(successHTML);
  } catch (error) {
    return c.html(html`<p style="color: var(--red);">Server error. Please try submitting again later.</p>`, 500);
  }
});

publicApi.get('/api/generator', async c => {
  try {
    const db = c.env.village_hall;

    const { results } = await db
      .prepare(
        `
      SELECT * FROM generator_logs
      ORDER BY date DESC, time_start DESC
    `,
      )
      .all();

    return c.json(results, 200, { 'Cache-Control': 'no-store' });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

publicApi.get('/api/generator/summary', async c => {
  try {
    const db = c.env.village_hall;

    const { results } = await db
      .prepare(
        `
      SELECT
          strftime('%Y', date) AS summary_year,
          COUNT(id) AS total_runs,
          ROUND(SUM(unixepoch(date || 'T' || time_end) - unixepoch(date || 'T' || time_start)) / 3600.0, 1) AS total_hours_run,
          SUM(fuel_start - fuel_end) AS total_fuel_used,
          ROUND(SUM(fuel_start - fuel_end) / (SUM(unixepoch(date || 'T' || time_end) - unixepoch(date || 'T' || time_start)) / 3600.0), 2) AS avg_burn_rate
      FROM generator_logs
      WHERE fuel_start IS NOT NULL AND fuel_end IS NOT NULL
      GROUP BY summary_year
      ORDER BY summary_year DESC
    `,
      )
      .all();

    return c.json(results, 200, { 'Cache-Control': 'public, max-age=600' });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

/**
 * Format a YYYY-MM-DD date in UK style (e.g., "Thu 10 Dec").
 */
function formatUkDate(dateStr) {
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
function getLondonToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Format a booking's time range for display.
 */
function formatTimeRange(startTime, endTime) {
  if (startTime && endTime) return `${startTime}–${endTime}`;
  if (startTime) return `${startTime}`;
  return 'All day';
}

/**
 * Format a recurring badge label (e.g. "↻ Weekly" or "↻ Monthly (1st Thursday)").
 */
function formatRecurringBadge(ev) {
  if (!ev.is_recurring) return '';
  if (!ev.week_of_month) return '<span class="booking-badge">↻ Weekly</span>';
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const ordinals = ['', '1st', '2nd', '3rd', '4th', '5th'];
  const dayIdx = ev.day_of_week ?? new Date(ev.date).getUTCDay();
  const ord = ordinals[ev.week_of_month] || `${ev.week_of_month}th`;
  return `<span class="booking-badge">↻ Monthly (${ord} ${days[dayIdx]})</span>`;
}

publicApi.get('/api/calendar', async c => {
  const db = c.env.village_hall;

  try {
    const londonToday = getLondonToday();
    const rawMonth = c.req.query('month');
    const monthParam = /^\d{4}-\d{2}$/.test(rawMonth || '') ? rawMonth : londonToday.slice(0, 7);

    const [year, month] = monthParam.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const monthStart = `${monthParam}-01`;
    const monthEnd = `${monthParam}-${String(daysInMonth).padStart(2, '0')}`;

    const prevDate = new Date(Date.UTC(year, month - 2, 1));
    const nextDate = new Date(Date.UTC(year, month, 1));
    const prevMonth = prevDate.toISOString().slice(0, 7);
    const nextMonth = nextDate.toISOString().slice(0, 7);
    const monthLabel = new Intl.DateTimeFormat('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(year, month - 1, 1)));

    const { results } = await db.prepare("SELECT * FROM bookings WHERE status IN ('approved', 'tentative')").all();

    const expanded = expandBookingsForRange(results || [], monthStart, monthEnd);
    const byDate = new Map();
    for (const item of expanded) {
      if (!byDate.has(item.date)) byDate.set(item.date, []);
      byDate.get(item.date).push(item);
    }

    // Monday-first offset: 0 = Mon ... 6 = Sun
    const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;

    let cellsHtml = '';
    for (let i = 0; i < firstWeekday; i++) {
      cellsHtml += '<div class="calendar-cell empty" aria-hidden="true"></div>';
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${monthParam}-${String(day).padStart(2, '0')}`;
      const dayEvents = byDate.get(dateStr) || [];
      const isToday = dateStr === londonToday ? ' is-today' : '';

      const eventsHtml = dayEvents
        .map(ev => {
          const timeText = formatTimeRange(ev.start_time, ev.end_time);
          const statusLabel = ev.status === 'tentative' ? 'Hold' : 'Approved';
          const statusClass = ev.status === 'tentative' ? 'status-tentative' : 'status-approved';
          const nameHtml = ev.url
            ? html`<a href="${ev.url}" onclick="event.stopPropagation()">${ev.name}</a>`
            : ev.name;
          return html`
            <li class="calendar-event ${statusClass}">
              <span class="event-time">${timeText}</span>
              <span class="event-name">${nameHtml}</span>
              <span class="event-status">${statusLabel}</span>
            </li>
          `;
        })
        .join('');

      cellsHtml += html`
        <div class="calendar-cell${isToday}" data-date="${dateStr}">
          <button
            type="button"
            class="calendar-day-btn"
            hx-get="/api/day-bookings?date=${dateStr}"
            hx-target="#day-bookings-panel"
            hx-swap="innerHTML"
            data-date="${dateStr}"
          >
            <span class="day-number">${day}</span>
          </button>
          ${dayEvents.length > 0 ? `<ul class="calendar-events">${eventsHtml}</ul>` : ''}
        </div>
      `;
    }

    const calendarHtml = html`
      <div class="hall-calendar">
        <div class="calendar-header">
          <button
            type="button"
            class="calendar-nav-btn"
            hx-get="/api/calendar?month=${prevMonth}"
            hx-target="closest .hall-calendar"
            hx-swap="outerHTML"
          >
            ← Prev
          </button>
          <h3 class="calendar-title">${monthLabel}</h3>
          <button
            type="button"
            class="calendar-nav-btn"
            hx-get="/api/calendar?month=${nextMonth}"
            hx-target="closest .hall-calendar"
            hx-swap="outerHTML"
          >
            Next →
          </button>
        </div>
        <div class="calendar-weekdays" role="row">
          <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span
          ><span>Sun</span>
        </div>
        <div class="calendar-grid">${cellsHtml}</div>
      </div>
    `;

    return c.html(calendarHtml, 200, { 'Cache-Control': 'no-cache' });
  } catch (error) {
    console.error('Calendar render error:', error);
    return c.html(html`<p class="error-text">⚠️ Unable to load calendar right now.</p>`, 500);
  }
});
publicApi.get('/api/upcoming', async c => {
  const db = c.env.village_hall;

  try {
    const rawDays = parseInt(c.req.query('days') || '14', 10);
    const days = Number.isFinite(rawDays) && rawDays > 0 ? Math.min(rawDays, 90) : 14;
    const includePast = c.req.query('past') === '1';
    const dedupe = c.req.query('dedupe') === '1';
    const compact = c.req.query('compact') === '1';

    const today = getLondonToday();
    const [y, m, d] = today.split('-').map(Number);
    const startDt = includePast ? new Date(Date.UTC(y, m - 1, d - 365)) : new Date(Date.UTC(y, m - 1, d));
    const startDate = startDt.toISOString().slice(0, 10);
    const endDt = new Date(Date.UTC(y, m - 1, d + days - 1));
    const endDate = endDt.toISOString().slice(0, 10);

    const { results } = await db.prepare("SELECT * FROM bookings WHERE status IN ('approved', 'tentative')").all();

    let expanded = expandBookingsForRange(results || [], startDate, endDate);

    if (dedupe) {
      const seenRecurringIds = new Set();
      expanded = expanded.filter(item => {
        if (!item.is_recurring) return true;
        if (seenRecurringIds.has(item.id)) return false;
        seenRecurringIds.add(item.id);
        return true;
      });
    }

    if (expanded.length === 0) {
      return c.html(html`<p class="no-bookings">Nothing scheduled for the next ${days} days.</p>`, 200, {
        'Cache-Control': 'no-cache',
      });
    }

    if (compact) {
      const itemsHtml = expanded
        .map(ev => {
          const timeText = formatTimeRange(ev.start_time, ev.end_time);
          const recurringBadge = formatRecurringBadge(ev);
          const holdBadge =
            ev.status === 'tentative' ? '<span class="booking-badge status-tentative">⏳ Hold</span>' : '';
          const nameHtml = ev.url ? html`<a href="${ev.url}">${ev.name}</a>` : ev.name;
          return html`
            <li class="upcoming-item upcoming-compact-item status-${ev.status}">
              <span class="upcoming-compact-date">${formatUkDate(ev.date)}</span>
              <span class="upcoming-time">${timeText}</span>
              <span class="upcoming-name">${nameHtml}</span>
              ${recurringBadge}${holdBadge}
            </li>
          `;
        })
        .join('');

      return c.html(`<ul class="upcoming-day-list upcoming-compact-list">${itemsHtml}</ul>`, 200, {
        'Cache-Control': 'no-cache',
      });
    }

    const grouped = new Map();
    for (const item of expanded) {
      if (!grouped.has(item.date)) grouped.set(item.date, []);
      grouped.get(item.date).push(item);
    }

    let listHtml = '<div class="upcoming-diary">';
    for (const [dateStr, items] of grouped.entries()) {
      const itemsHtml = items
        .map(ev => {
          const timeText = formatTimeRange(ev.start_time, ev.end_time);
          const recurringBadge = formatRecurringBadge(ev);
          const holdBadge =
            ev.status === 'tentative' ? '<span class="booking-badge status-tentative">⏳ Hold</span>' : '';
          const nameHtml = ev.url ? html`<a href="${ev.url}">${ev.name}</a>` : ev.name;
          return html`
            <li class="upcoming-item status-${ev.status}">
              <span class="upcoming-time">${timeText}</span>
              <span class="upcoming-name">${nameHtml}</span>
              ${recurringBadge}${holdBadge}
            </li>
          `;
        })
        .join('');

      const pastClass = dateStr < today ? ' status-past' : '';
      listHtml += html`
        <section class="upcoming-day-group${pastClass}">
          <h4 class="upcoming-day-heading">${formatUkDate(dateStr)}</h4>
          <ul class="upcoming-day-list">
            ${itemsHtml}
          </ul>
        </section>
      `;
    }
    listHtml += '</div>';

    return c.html(listHtml, 200, { 'Cache-Control': 'no-cache' });
  } catch (error) {
    console.error('Upcoming diary error:', error);
    return c.html(html`<p class="error-text">⚠️ Unable to load upcoming events right now.</p>`, 500);
  }
});

export default publicApi;
