import { readdir, readFile } from 'node:fs/promises';
import { pool, closePool } from './pool.js';

async function migrate(): Promise<void> {
  const directory = new URL('../../db/migrations/', import.meta.url);
  const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();
  const client = await pool.connect();
  try {
    // Serializa las ejecuciones para evitar aplicar la misma migración dos veces.
    await client.query('SELECT pg_advisory_lock(741903)');
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        nombre text PRIMARY KEY,
        aplicado_en timestamptz NOT NULL DEFAULT now()
      )
    `);
    for (const file of files) {
      const applied = await client.query('SELECT 1 FROM schema_migrations WHERE nombre = $1', [file]);
      if (applied.rowCount) continue;
      await client.query('BEGIN');
      try {
        await client.query(await readFile(new URL(file, directory), 'utf8'));
        await client.query('INSERT INTO schema_migrations (nombre) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`[migrate] Aplicada: ${file}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
    console.log('[migrate] Base de datos actualizada.');
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock(741903)');
    } finally {
      client.release();
    }
  }
}

try {
  await migrate();
} catch (error) {
  console.error('[migrate] No se pudieron aplicar las migraciones.', error);
  process.exitCode = 1;
} finally {
  await closePool();
}
