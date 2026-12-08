// src/routes/admin.js
import { Hono } from 'hono';
import { html } from '../helpers/html.js';
import { isValidBookingUrl, TIME_SLOTS } from '../helpers/schedule.js';

const admin = new Hono();

/**
 * Parse request body as JSON or FormData.
 */
async function parseBody(c) {
  const ct = c.req.header('content-type') || '';
  if (ct.includes('application/json')) {
    return await c.req.json();
  }
  const fd = await c.req.formData();
  return Object.fromEntries(fd.entries());
}

/**
 * Normalize and validate booking fields from a request payload.
 */
function normalizeBookingInput(raw) {
  const name = raw.name?.toString().trim() || '';
  const email = raw.email?.toString().trim() || 'admin-override@westmuir.internal';
  const isRecurring = raw.is_recurring === true || raw.is_recurring === 1 || raw.is_recurring === '1' ? 1 : 0;
  const date = raw.date?.toString().trim() || '';
  const dayOfWeek = raw.day_of_week !== undefined && raw.day_of_week !== '' && raw.day_of_week !== null
    ? parseInt(raw.day_of_week, 10)
    : (date ? new Date(date).getUTCDay() : null);
  const rawWom = raw.week_of_month?.toString().trim();
  const weekOfMonth = isRecurring && rawWom ? parseInt(rawWom, 10) : null;
  const endDate = raw.end_date?.toString().trim() || null;
  const startTime = raw.start_time?.toString().trim() || null;
  const endTime = raw.end_time?.toString().trim() || null;
  const url = raw.url?.toString().trim() || null;
  const status = raw.status?.toString().trim() || 'approved';

  return { name, email, isRecurring, date, dayOfWeek, weekOfMonth, endDate, startTime, endTime, url, status };
}

admin.get('/admin/bookings', async c => {
  try {
    const db = c.env.village_hall;
    const { results } = await db.prepare('SELECT * FROM bookings ORDER BY date ASC, start_time ASC').all();
    return c.json({ bookings: results || [] });
  } catch (error) {
    console.error('Failed to fetch bookings JSON:', error);
    return c.json({ error: 'Failed to load bookings' }, 500);
  }
});

admin.post('/admin/booking', async c => {
  try {
    const db = c.env.village_hall;
    const data = normalizeBookingInput(await parseBody(c));

    if (!data.name || !data.date) {
      return c.json({ error: 'Name and date are required.' }, 400);
    }
    if (data.startTime && data.endTime && data.startTime >= data.endTime) {
      return c.json({ error: 'End time must be after start time.' }, 400);
    }
    if (!isValidBookingUrl(data.url)) {
      return c.json({ error: 'Info URL must start with / or https://.' }, 400);
    }

    const res = await db
      .prepare(
        `INSERT INTO bookings (date, name, email, status, is_recurring, day_of_week, week_of_month, end_date, start_time, end_time, url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        data.date,
        data.name,
        data.email,
        data.status,
        data.isRecurring,
        data.isRecurring ? data.dayOfWeek : null,
        data.weekOfMonth,
        data.isRecurring ? data.endDate : null,
        data.startTime,
        data.endTime,
        data.url,
      )
      .run();

    const id = res.meta?.last_row_id;
    const booking = await db.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first();
    return c.json({ booking }, 201);
  } catch (error) {
    console.error('Failed to create booking:', error);
    return c.json({ error: 'Failed to create booking' }, 500);
  }
});

admin.post('/admin/booking/:id/status', async c => {
  try {
    const db = c.env.village_hall;
    const id = c.req.param('id');
    const body = await parseBody(c);
    const status = body.status?.toString().trim();

    if (!status) {
      return c.json({ error: 'Missing status' }, 400);
    }

    await db.prepare('UPDATE bookings SET status = ? WHERE id = ?').bind(status, id).run();
    const booking = await db.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first();
    return c.json({ booking });
  } catch (error) {
    console.error('Failed to update booking status:', error);
    return c.json({ error: 'Failed to update status' }, 500);
  }
});

/**
 * Render the full admin bookings queue HTML.
 */
async function renderAdminQueue(db) {
  const { results } = await db.prepare('SELECT * FROM bookings ORDER BY date ASC').all();

  if (!results || results.length === 0) {
    return html`<p>No bookings found in the database.</p>`;
  }

  let queueHtml = '';
  results.forEach(b => {
    let badgeClass = 'badge-tentative';
    if (b.status === 'approved') badgeClass = 'badge-approved';
    if (b.status === 'denied') badgeClass = 'badge-denied';
    if (b.status === 'cancelled') badgeClass = 'badge-cancelled';
    const statusLabel = b.status.charAt(0).toUpperCase() + b.status.slice(1);

    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const ordinals = ['', '1st', '2nd', '3rd', '4th', '5th'];
    const timeDetails = b.start_time && b.end_time ? ` (${b.start_time}–${b.end_time})` : ' (All day)';
    const recurringLabel = b.week_of_month
      ? `<span class="repeat-icon">↻</span> ${ordinals[b.week_of_month] || `${b.week_of_month}th`} ${days[b.day_of_week]} of month`
      : `<span class="repeat-icon">↻</span> Every ${days[b.day_of_week]}`;
    const eventDetails = (b.is_recurring ? recurringLabel : b.date) + timeDetails;
    const urlHtml = b.url ? html` <a href="${b.url}" target="_blank" style="font-size: 0.85em;">${b.url}</a>` : '';

    queueHtml += html`
      <div class="booking-row status-${b.status}" id="booking-container-${b.id}">
        <div class="booking-info">
          <span
            class="date"
            style="font-weight: bold; color: ${b.is_recurring ? 'var(--purple-6)' : 'var(--text-1)'};"
            >${eventDetails}</span
          >
          <span class="name" style="color: var(--text-1);">— ${b.name} (${b.email})${urlHtml}</span>
          <span class="badge ${badgeClass}">${statusLabel}</span>
        </div>
        <div class="action-cell" style="display: flex; gap: var(--size-2); align-items: center; flex-wrap: wrap;">
          ${
            b.status !== 'approved' && b.status !== 'cancelled'
              ? `
            <button class="btn-approve-action"
              hx-post="/admin/approve"
              hx-vals='{"id": ${b.id}, "status": "approved"}'
              hx-target="#booking-container-${b.id}"
              hx-swap="outerHTML">Approve</button>
          `
              : ''
          }
          ${
            b.status !== 'denied' && b.status !== 'cancelled'
              ? `
            <button class="btn-deny-action"
              hx-post="/admin/approve"
              hx-vals='{"id": ${b.id}, "status": "denied"}'
              hx-target="#booking-container-${b.id}"
              hx-swap="outerHTML">Deny</button>
          `
              : ''
          }
          ${
            b.status !== 'tentative'
              ? `
            <button class="btn-tentative-action"
              hx-post="/admin/approve"
              hx-vals='{"id": ${b.id}, "status": "tentative"}'
              hx-target="#booking-container-${b.id}"
              hx-swap="outerHTML">Reset</button>
          `
              : ''
          }
          ${
            b.status !== 'cancelled'
              ? `
            <button class="btn-cancel-action"
              hx-post="/admin/approve"
              hx-vals='{"id": ${b.id}, "status": "cancelled"}'
              hx-confirm="Are you sure you want to flag this event as Cancelled?"
              hx-target="#booking-container-${b.id}"
              hx-swap="outerHTML">
              Cancel Booking
            </button>
          `
              : ''
          }
          <button class="btn-edit-action"
            hx-get="/admin/booking/${b.id}/edit"
            hx-target="#booking-container-${b.id}"
            hx-swap="outerHTML">Edit</button>
          <button class="btn-delete-action"
            hx-delete="/admin/booking/${b.id}"
            hx-confirm="Permanently delete this booking?"
            hx-target="closest .dashboard-list"
            hx-swap="innerHTML">Delete</button>
        </div>
      </div>
    `;
  });

  return queueHtml;
}

admin.get('/admin/queue', async c => {
  try {
    const db = c.env.village_hall;
    return c.html(await renderAdminQueue(db));
  } catch (error) {
    console.log(error.toString());
    return c.html(html`<p>Error loading log entries.</p>`, 500);
  }
});

admin.get('/admin/booking/:id/edit', async c => {
  try {
    const db = c.env.village_hall;
    const id = c.req.param('id');
    const b = await db.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first();

    if (!b) {
      return c.html(html`<p>Booking not found.</p>`, 404);
    }

    const startOptions = TIME_SLOTS.map(
      t => `<option value="${t}"${b.start_time === t ? ' selected' : ''}>${t}</option>`,
    ).join('');
    const endOptions = TIME_SLOTS.map(
      t => `<option value="${t}"${b.end_time === t ? ' selected' : ''}>${t}</option>`,
    ).join('');
    const weekOfMonthOptions = [
      ['', 'Every week'],
      ['1', '1st of the month'],
      ['2', '2nd of the month'],
      ['3', '3rd of the month'],
      ['4', '4th of the month'],
      ['5', '5th of the month'],
    ]
      .map(([val, label]) => {
        const selected = (b.week_of_month == null ? '' : String(b.week_of_month)) === val ? ' selected' : '';
        return `<option value="${val}"${selected}>${label}</option>`;
      })
      .join('');

    return c.html(html`
      <div class="booking-row booking-edit-row" id="booking-container-${b.id}">
        <form
          hx-post="/admin/booking/${b.id}"
          hx-target="closest .dashboard-list"
          hx-swap="innerHTML"
          style="display: grid; gap: var(--size-2); width: 100%;"
        >
          <div style="display: flex; flex-wrap: wrap; gap: var(--size-2);">
            <input type="text" name="name" value="${b.name}" required placeholder="Name" style="flex: 1; min-width: 160px;" />
            <input type="date" name="date" value="${b.date}" required />
            ${b.is_recurring ? `<input type="date" name="end_date" value="${b.end_date || ''}" placeholder="End date" />` : ''}
            ${b.is_recurring ? `<select name="week_of_month">${weekOfMonthOptions}</select>` : ''}
            <select name="start_time">
              <option value="">All day (start)</option>
              ${startOptions}
            </select>
            <select name="end_time">
              <option value="">All day (end)</option>
              ${endOptions}
            </select>
            <input type="text" name="url" value="${b.url || ''}" list="post-urls" placeholder="Info / Post URL" style="flex: 1; min-width: 160px;" />
            <select name="status">
              <option value="tentative"${b.status === 'tentative' ? ' selected' : ''}>Tentative</option>
              <option value="approved"${b.status === 'approved' ? ' selected' : ''}>Approved</option>
              <option value="denied"${b.status === 'denied' ? ' selected' : ''}>Denied</option>
              <option value="cancelled"${b.status === 'cancelled' ? ' selected' : ''}>Cancelled</option>
            </select>
          </div>
          <div style="display: flex; gap: var(--size-2);">
            <button type="submit" class="btn-approve-action">Save</button>
            <button type="button" class="btn-tentative-action" hx-get="/admin/queue" hx-target="closest .dashboard-list" hx-swap="innerHTML">Cancel</button>
          </div>
        </form>
      </div>
    `);
  } catch (error) {
    console.error('Failed to load edit form:', error);
    return c.html(html`<p>Error loading edit form.</p>`, 500);
  }
});

admin.post('/admin/booking/:id', async c => {
  try {
    const db = c.env.village_hall;
    const id = c.req.param('id');
    const data = normalizeBookingInput(await parseBody(c));

    if (!data.name || !data.date || !data.status) {
      return c.json({ error: 'Name, date, and status are required.' }, 400);
    }
    if (data.startTime && data.endTime && data.startTime >= data.endTime) {
      return c.json({ error: 'End time must be after start time.' }, 400);
    }
    if (!isValidBookingUrl(data.url)) {
      return c.json({ error: 'Info URL must start with / or https://.' }, 400);
    }

    await db
      .prepare(
        `UPDATE bookings
         SET name = ?, date = ?, is_recurring = ?, day_of_week = ?, week_of_month = ?, end_date = ?, start_time = ?, end_time = ?, url = ?, status = ?
         WHERE id = ?`,
      )
      .bind(
        data.name,
        data.date,
        data.isRecurring,
        data.isRecurring ? data.dayOfWeek : null,
        data.weekOfMonth,
        data.isRecurring ? data.endDate : null,
        data.startTime,
        data.endTime,
        data.url,
        data.status,
        id,
      )
      .run();

    const booking = await db.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first();
    return c.json({ booking });
  } catch (error) {
    console.error('Failed to update booking:', error);
    return c.json({ error: 'Failed to update booking' }, 500);
  }
});

admin.delete('/admin/booking/:id', async c => {
  try {
    const db = c.env.village_hall;
    const id = c.req.param('id');
    await db.prepare('DELETE FROM bookings WHERE id = ?').bind(id).run();
    return c.json({ deleted: id });
  } catch (error) {
    console.error('Failed to delete booking:', error);
    return c.json({ error: 'Failed to delete booking' }, 500);
  }
});

admin.post('/admin/approve', async c => {
  try {
    const db = c.env.village_hall;

    const formData = await c.req.formData();
    const id = formData.get('id');
    const targetStatus = formData.get('status'); // 'approved', 'denied', 'tentative', or 'cancelled'

    if (!id || !targetStatus) {
      return c.text('Missing parameters', 400);
    }

    await db.prepare('UPDATE bookings SET status = ? WHERE id = ?').bind(targetStatus, id).run();

    const b = await db.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first();

    let badgeClass = 'badge-tentative';
    if (b.status === 'approved') badgeClass = 'badge-approved';
    if (b.status === 'denied') badgeClass = 'badge-denied';
    if (b.status === 'cancelled') badgeClass = 'badge-cancelled';

    const statusLabel = b.status.charAt(0).toUpperCase() + b.status.slice(1);
    const timeDetails = b.start_time && b.end_time ? ` (${b.start_time}–${b.end_time})` : '';
    const eventDetails = (b.is_recurring ? `🔄 Weekly (Day ${b.day_of_week})` : b.date) + timeDetails;

    return c.html(
      html`
        <div
          class="booking-row status-${b.status}"
          id="booking-container-${b.id}"
          style="display: flex; align-items: center; justify-content: space-between; background: var(--surface-2); padding: var(--size-3); margin-bottom: var(--size-2); border-radius: var(--radius-2); border: var(--border-size-1) solid var(--surface-3);"
        >
          <div class="booking-info">
            <span
              class="date"
              style="font-weight: bold; color: ${b.is_recurring ? 'var(--purple-6)' : 'var(--text-1)'};"
              >${eventDetails}</span
            >
            <span class="name" style="color: var(--text-1);">— ${b.name} (${b.email})</span>
            <span
              class="badge ${badgeClass}"
              style="padding: var(--size-1) var(--size-2); border-radius: var(--radius-1); font-size: var(--font-size-0); font-weight: bold;"
              >${statusLabel}</span
            >
          </div>
          <div class="action-cell" style="display: flex; gap: var(--size-2); align-items: center;">
            ${
              b.status !== 'approved' && b.status !== 'cancelled'
                ? `
            <button class="btn-approve-action"
              hx-post="/admin/approve"
              hx-vals='{"id": ${b.id}, "status": "approved"}'
              hx-target="#booking-container-${b.id}"
              hx-swap="outerHTML">Approve</button>
          `
                : ''
            }
            ${
              b.status !== 'denied' && b.status !== 'cancelled'
                ? `
            <button  class="btn-deny-action"
              hx-post="/admin/approve"
              hx-vals='{"id": ${b.id}, "status": "denied"}'
              hx-target="#booking-container-${b.id}"
              hx-swap="outerHTML">Deny</button>
          `
                : ''
            }
            ${
              b.status !== 'tentative'
                ? `
            <button  class="btn-tentative-action"
              hx-post="/admin/approve"
              hx-vals='{"id": ${b.id}, "status": "tentative"}'
              hx-target="#booking-container-${b.id}"
              hx-swap="outerHTML">Reset</button>
          `
                : ''
            }
            ${
              b.status !== 'cancelled'
                ? `
            <button  class="btn-cancel-action"
              hx-post="/admin/approve"
              hx-vals='{"id": ${b.id}, "status": "cancelled"}'
              Zhx-confirm="Are you sure you want to flag this event as Cancelled?"
              hx-target="#booking-container-${b.id}"
              hx-swap="outerHTML">
              Cancel Booking
            </button>
          `
                : ''
            }
          </div>
        </div>
      `,
    );
  } catch (error) {
    console.error('Dashboard button processing failure:', error);
    return c.text('Failed to complete administrative state update', 500);
  }
});

admin.post('/admin/create-recurring', async c => {
  try {
    const db = c.env.village_hall;

    const formData = await c.req.formData();
    const name = formData.get('name')?.trim();
    const dayOfWeek = parseInt(formData.get('day_of_week'), 10);
    const startDate = formData.get('start_date');
    const endDate = formData.get('end_date') || null;
    const startTime = formData.get('start_time')?.trim() || null;
    const endTime = formData.get('end_time')?.trim() || null;
    const url = formData.get('url')?.trim() || null;
    const rawWeekOfMonth = formData.get('week_of_month')?.trim();
    const weekOfMonth = rawWeekOfMonth ? parseInt(rawWeekOfMonth, 10) : null;

    if (!name || isNaN(dayOfWeek) || !startDate) {
      return c.html(html`<p style="color:#e53e3e;">⚠️ Missing required creation fields.</p>`, 400);
    }

    if (startTime && endTime && startTime >= endTime) {
      return c.html(html`<p style="color:#e53e3e;">⚠️ End time must be after start time.</p>`, 400);
    }

    if (!isValidBookingUrl(url)) {
      return c.html(html`<p style="color:#e53e3e;">⚠️ Info URL must start with / or https://.</p>`, 400);
    }

    await db
      .prepare(
        `
        INSERT INTO bookings (date, name, email, status, is_recurring, day_of_week, end_date, start_time, end_time, url, week_of_month)
        VALUES (?, ?, 'admin-override@westmuir.internal', 'approved', 1, ?, ?, ?, ?, ?, ?)
      `,
      )
      .bind(startDate, name, dayOfWeek, endDate, startTime, endTime, url, weekOfMonth)
      .run();

    return c.html(
      html`
        <div style="background: #f0fff4; border: 1px solid #38a169; padding: 1rem; border-radius: 6px; color: #22543d;">
          <strong>✅ Success!</strong> "${name}" has been permanently approved as a weekly block slot. <br /><small
            ><a href="/admin" style="color: #2f855a; font-weight:bold;">Refresh dashboard queue</a> to view or modify
            elements.</small
          >
        </div>
      `,
    );
  } catch (error) {
    console.error('Failed to commit recurring template structure:', error);
    return c.html("<p style='color:#e53e3e;'>⚠️ DB Error: Unable to complete schedule lock.</p>", 500);
  }
});

admin.post('/admin/generator', async c => {
  try {
    const db = c.env.village_hall;
    const formData = await c.req.formData();

    const logId = formData.get('id');
    if (!logId) {
      return c.json({ error: 'Bad Request: Missing unique entry identifier.' }, 400);
    }

    const fields = [
      'date',
      'time_start',
      'time_end',
      'battery_start',
      'battery_end',
      'fuel_start',
      'fuel_end',
      'oil_press_start',
      'oil_press_end',
      'oil_level',
      'coolant',
      'reason',
      'initials',
      'notes',
    ];

    const logEntry = { id: logId.toString().trim() };

    for (const key of fields) {
      const value = formData.get(key);
      if (value === null || value === undefined) {
        logEntry[key] = null;
        continue;
      }
      const trimmed = value.toString().trim();
      logEntry[key] = trimmed === '' || trimmed === '-' ? null : trimmed;
    }

    if (logEntry.battery_start) logEntry.battery_start = parseFloat(logEntry.battery_start);
    if (logEntry.battery_end) logEntry.battery_end = parseFloat(logEntry.battery_end);
    if (logEntry.fuel_start) logEntry.fuel_start = parseInt(logEntry.fuel_start, 10);
    if (logEntry.fuel_end) logEntry.fuel_end = parseInt(logEntry.fuel_end, 10);
    if (logEntry.oil_press_start) logEntry.oil_press_start = parseInt(logEntry.oil_press_start, 10);
    if (logEntry.oil_press_end) logEntry.oil_press_end = parseInt(logEntry.oil_press_end, 10);

    await db
      .prepare(
        `
      INSERT INTO generator_logs (
        id, date, time_start, time_end,
        battery_start, battery_end, fuel_start, fuel_end,
        oil_press_start, oil_press_end, oil_level, coolant,
        reason, initials, notes
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
      ON CONFLICT(id) DO UPDATE SET
        date=excluded.date, time_start=excluded.time_start, time_end=excluded.time_end,
        battery_start=excluded.battery_start, battery_end=excluded.battery_end,
        fuel_start=excluded.fuel_start, fuel_end=excluded.fuel_end,
        oil_press_start=excluded.oil_press_start, oil_press_end=excluded.oil_press_end,
        oil_level=excluded.oil_level, coolant=excluded.coolant,
        reason=excluded.reason, initials=excluded.initials, notes=excluded.notes
    `,
      )
      .bind(
        logEntry.id,
        logEntry.date,
        logEntry.time_start,
        logEntry.time_end,
        logEntry.battery_start,
        logEntry.battery_end,
        logEntry.fuel_start,
        logEntry.fuel_end,
        logEntry.oil_press_start,
        logEntry.oil_press_end,
        logEntry.oil_level,
        logEntry.coolant,
        logEntry.reason,
        logEntry.initials,
        logEntry.notes,
      )
      .run();

    return c.json({ success: true, log: logEntry });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

admin.delete('/admin/generator/:id', async c => {
  try {
    const db = c.env.village_hall;
    const logId = c.req.param('id');

    if (!logId) {
      return c.json({ error: 'Missing log entry identifier.' }, 400);
    }

    await db.prepare(`DELETE FROM generator_logs WHERE id = ?`).bind(logId).run();

    return c.json({ success: true, id: logId });
  } catch (error) {
    return c.json({ error: error.message }, 500);
  }
});

export default admin;
