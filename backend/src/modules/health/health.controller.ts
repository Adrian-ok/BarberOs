import type { RequestHandler } from 'express';
import { checkDatabase } from './health.service.js';

export const getHealth: RequestHandler = async (_req, res) => {
  const database = await checkDatabase();
  const healthy = database.status === 'up';

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    database: database.status,
    latencyMs: database.latencyMs,
    uptime: Number(process.uptime().toFixed(2)),
    timestamp: new Date().toISOString(),
    ...(database.error ? { error: database.error } : {}),
  });
};
