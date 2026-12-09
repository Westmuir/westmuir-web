// src/routes/contact.js
import { Hono } from 'hono';
import { html } from '../helpers/html.js';

const contact = new Hono();

contact.post('/api/submit-contact', async c => {
  try {
    const env = c.env;
    const formData = await c.req.formData();

    const turnstileToken = formData.get('cf-turnstile-response');
    const secretKey = env.TURNSTILE_SECRET;

    const verifyResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: secretKey,
        response: turnstileToken,
      }),
    });

    const verifyResult = await verifyResponse.json();

    if (!verifyResult.success) {
      return c.html(
        html`<p style="color: var(--red); padding: 1rem; border: 1px solid var(--red); border-radius: 0.5rem;">
          Security verification failed. Please refresh and try again.
        </p>`,
        403,
      );
    }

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

export default contact;
