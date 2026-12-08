// src/routes/auth.js
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { html } from '../helpers/html.js';

const auth = new Hono();

auth.post('/api/login', async c => {
  const formData = await c.req.formData();
  const username = formData.get('username');
  const password = formData.get('password');
  const nextPath = formData.get('next') || '/admin';
  const db = c.env.village_hall;

  // 1. Fetch the user row from D1
  const user = await db.prepare('SELECT id, password_hash, role FROM users WHERE username = ?').bind(username).first();

  // 2. Safely verify the scrypt hash
  if (!user || !verifyScrypt(password, user.password_hash)) {
    return c.html(html`<p style="color:red;">Invalid username or password.</p>`, 200);
  }

  // Clean up expired sessions
  const nowSeconds = Math.floor(Date.now() / 1000);
  await db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(nowSeconds).run();

  // 3. Create a unique session token
  const sessionToken = crypto.randomUUID();
  const expiresAt = nowSeconds + 24 * 60 * 60; // 24 Hours

  // 4. Save session to D1
  await db
    .prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(sessionToken, user.id, expiresAt)
    .run();

  // 5. Build environment-aware cookie headers
  const isProduction = new URL(c.req.url).protocol === 'https:';
  const secureFlag = isProduction ? ' Secure;' : '';

  const headers = new Headers({ 'HX-Redirect': nextPath });
  headers.append(
    'Set-Cookie',
    `session=${sessionToken}; Path=/; HttpOnly;${secureFlag} SameSite=Strict; Max-Age=86400`,
  );
  headers.append('Set-Cookie', `user_role=${user.role}; Path=/;${secureFlag} SameSite=Strict; Max-Age=86400`);

  return new Response('Success', {
    status: 200,
    headers,
  });
});

auth.post('/api/logout', async c => {
  // 1. Extract the session cookie to identify what token to destroy
  const cookieHeader = c.req.header('Cookie') || '';
  const match = cookieHeader.match(/session=([^;]+)/);
  const token = match ? match[1] : null;

  const db = c.env.village_hall;
  if (token) {
    try {
      // 2. Remove the session from D1 so the token is immediately invalidated
      await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    } catch (error) {
      console.error('Failed to delete session from D1:', error);
    }
  }

  const isProduction = new URL(c.req.url).protocol === 'https:';
  const secureFlag = isProduction ? ' Secure;' : '';

  const headers = new Headers({ 'HX-Redirect': '/' });
  headers.append('Set-Cookie', `session=; Path=/; HttpOnly;${secureFlag} SameSite=Strict; Max-Age=0`);
  headers.append('Set-Cookie', `user_role=; Path=/;${secureFlag} SameSite=Strict; Max-Age=0`);

  return new Response('Logged Out', {
    status: 200,
    headers,
  });
});

function verifyScrypt(password, storedHash) {
  try {
    // 1. Defensively clean up the incoming string/password
    const cleanPassword = String(password).trim();
    const cleanStoredHash = String(storedHash).trim();

    // 2. Destructure the hash parameters
    const parts = cleanStoredHash.split('$');
    if (parts.length !== 5) {
      console.error('Invalid hash format found in database.');
      return false;
    }

    const [N_str, r_str, p_str, saltHex, hashHex] = parts;

    // 3. Convert explicitly to Numbers and Buffers
    const N = Number(N_str);
    const r = Number(r_str);
    const p = Number(p_str);
    const salt = Buffer.from(saltHex, 'hex');
    const expectedKey = Buffer.from(hashHex, 'hex');

    // 4. Generate the key to match against
    // Ensure the length parameter (64) is exactly identical to hash.js
    const derivedKey = crypto.scryptSync(cleanPassword, salt, 64, { N, r, p });

    // 5. Secure timing-safe comparison
    return crypto.timingSafeEqual(derivedKey, expectedKey);
  } catch (error) {
    console.error('Scrypt verification failed entirely:', error);
    return false;
  }
}

export default auth;
