import { query } from '../../db/pool.js';

export interface DatabaseHealth {
  status: 'up' | 'down';
  latencyMs: number | null;
  error?: string;
}

export async function checkDatabase(): Promise<DatabaseHealth> {
  const startedAt = performance.now();

  try {
    await query('SELECT 1');
    return {
      status: 'up',
      latencyMs: Math.round(performance.now() - startedAt),
    };
  } catch (error) {
    return {
      status: 'down',
      latencyMs: null,
      error: error instanceof Error ? error.message : 'Unknown database error',
    };
  }
}
