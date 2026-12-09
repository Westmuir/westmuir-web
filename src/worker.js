// src/worker.js
import { Hono } from 'hono';
import { adminMiddleware } from './middleware/admin.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import contact from './routes/contact.js';
import generator from './routes/generator.js';
import hallBookings from './routes/hall-bookings.js';

const app = new Hono();

// Protect /admin, /admin/*, and /api/admin/*
app.use('/admin', adminMiddleware);
app.use('/admin/*', adminMiddleware);
app.use('/api/admin/*', adminMiddleware);

// Mount route modules
app.route('/', authRoutes);
app.route('/', adminRoutes);
app.route('/', hallBookings);
app.route('/', contact);
app.route('/', generator);

// Fall through to Static Assets
app.all('*', c => c.env.ASSETS.fetch(c.req.raw));

export default app;
