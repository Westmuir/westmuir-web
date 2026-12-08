// src/worker.js
import { Hono } from 'hono';
import { adminMiddleware } from './middleware/admin.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import publicApiRoutes from './routes/public-api.js';

const app = new Hono();

// Protect /admin, /admin/*, and /api/admin/*
app.use('/admin', adminMiddleware);
app.use('/admin/*', adminMiddleware);
app.use('/api/admin/*', adminMiddleware);

// Mount route modules
app.route('/', authRoutes);
app.route('/', publicApiRoutes);
app.route('/', adminRoutes);

// Fall through to Static Assets
app.all('*', c => c.env.ASSETS.fetch(c.req.raw));

export default app;
