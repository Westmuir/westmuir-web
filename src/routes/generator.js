// src/routes/generator.js
import { Hono } from 'hono';

const generator = new Hono();

generator.get('/api/generator', async c => {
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

generator.get('/api/generator/summary', async c => {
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

export default generator;
