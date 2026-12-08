// src/routes/public-api.js
import { Hono } from 'hono';
import { html } from '../helpers/html.js';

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
    const db = c.env.village_hall;

    // 1. Parse the incoming standard HTML form data submitted via HTMX
    const formData = await c.req.formData();
    const date = formData.get('date');
    const name = formData.get('name')?.trim();
    const email = formData.get('email')?.trim();
    const turnstileToken = formData.get('cf-turnstile-response');

    const turnstileSecret = c.env.TURNSTILE_SECRET || '1x00000000000000000000000000000000AA';

    // 2. Simple server-side validation check
    if (!date || !name || !email) {
      return c.html(html`<p class="error-msg">⚠️ Missing required form fields. Please fill out all entries.</p>`);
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

    // 3. Calculate the day of the week for the user's requested date
    const requestedDateObj = new Date(date);
    const requestedDayOfWeek = requestedDateObj.getDay();

    // 4. Scan for a conflicting SINGLE booking on that exact date
    const singleConflict = await db
      .prepare("SELECT id FROM bookings WHERE date = ? AND status = 'approved' AND is_recurring = 0")
      .bind(date)
      .first();

    // 5. Scan for a conflicting RECURRING booking that matches this day of the week
    const recurringConflict = await db
      .prepare(
        `
    SELECT name FROM bookings
    WHERE is_recurring = 1
      AND status = 'approved'
      AND day_of_week = ?
      AND date <= ?
      AND (end_date IS NULL OR end_date >= ?)
  `,
      )
      .bind(requestedDayOfWeek, date, date)
      .first();

    // 6. Block submission if either conflict exists
    if (singleConflict || recurringConflict) {
      const conflictName = recurringConflict ? recurringConflict.name : 'another reservation';
      return c.html(
        html`
          <div
            class="booking-error-message"
            style="border: 2px solid #e53e3e; padding: 1rem; background: #fff5f5; border-radius: 6px;"
          >
            <h4 style="color: #c53030; margin-top:0;">🚫 Date Unavailable</h4>
            <p>
              Sorry, <strong>${date}</strong> is unavailable because it conflicts with an approved slot
              (${conflictName}).
            </p>
            <button class="btn-submit" onclick="window.location.reload()">Choose a Different Date</button>
          </div>
        `,
      );
    }

    // 7. Insert the incoming booking safely using SQL parameterized variables (?)
    await db
      .prepare("INSERT INTO bookings (date, name, email, status) VALUES (?, ?, ?, 'tentative')")
      .bind(date, name, email)
      .run();

    // 8. Return a clean confirmation message fragment back to the browser
    return c.html(
      html`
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
      `,
    );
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

export default publicApi;
