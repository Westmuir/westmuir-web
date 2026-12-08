// src/routes/admin.js
import { Hono } from 'hono';
import { html } from '../helpers/html.js';

const admin = new Hono();

admin.get('/admin/queue', async c => {
  try {
    const db = c.env.village_hall;

    const { results } = await db.prepare('SELECT * FROM bookings ORDER BY date ASC').all();

    if (!results || results.length === 0) {
      return c.html(html`<p>No bookings found in the database.</p>`);
    }

    let queueHtml = '';
    results.forEach(b => {
      let badgeClass = 'badge-tentative';
      if (b.status === 'approved') badgeClass = 'badge-approved';
      if (b.status === 'denied') badgeClass = 'badge-denied';
      if (b.status === 'cancelled') badgeClass = 'badge-cancelled';
      const statusLabel = b.status.charAt(0).toUpperCase() + b.status.slice(1);

      const eventDetails = b.is_recurring ? `<span class="repeat-icon">↻</span> Weekly (Day ${b.day_of_week})` : b.date;
      queueHtml += html`
        <div class="booking-row status-${b.status}" id="booking-container-${b.id}">
          <div class="booking-info">
            <span
              class="date"
              style="font-weight: bold; color: ${b.is_recurring ? 'var(--purple-6)' : 'var(--text-1)'};"
              >${eventDetails}</span
            >
            <span class="name" style="color: var(--text-1);">— ${b.name} (${b.email})</span>
            <span class="badge ${badgeClass}">${statusLabel}</span>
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
      `;
    });

    return c.html(queueHtml);
  } catch (error) {
    console.log(error.toString());
    return c.html(html`<p>Error loading log entries.</p>`, 500);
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
    const eventDetails = b.is_recurring ? `🔄 Weekly (Day ${b.day_of_week})` : b.date;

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

    if (!name || isNaN(dayOfWeek) || !startDate) {
      return c.html(html`<p style="color:#e53e3e;">⚠️ Missing required creation fields.</p>`, 400);
    }

    await db
      .prepare(
        `
        INSERT INTO bookings (date, name, email, status, is_recurring, day_of_week, end_date)
        VALUES (?, ?, 'admin-override@westmuir.internal', 'approved', 1, ?, ?)
      `,
      )
      .bind(startDate, name, dayOfWeek, endDate)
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
