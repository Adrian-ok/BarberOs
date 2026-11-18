import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool, closePool } from './pool.js';
import { emailSchema, nombreSchema, passwordSchema } from '../modules/auth/auth.schemas.js';

const cuentaSchema = z.object({ email: emailSchema, password: passwordSchema });

async function seed(): Promise<void> {
  const admin = cuentaSchema.parse({
    email: process.env.SEED_ADMIN_EMAIL,
    password: process.env.SEED_ADMIN_PASSWORD,
  });
  const hayBarbero = [
    process.env.SEED_BARBERO_EMAIL, process.env.SEED_BARBERO_PASSWORD, process.env.SEED_BARBERO_NOMBRE,
  ].some(Boolean);
  const barbero = hayBarbero ? cuentaSchema.extend({ nombre: nombreSchema }).parse({
    email: process.env.SEED_BARBERO_EMAIL,
    password: process.env.SEED_BARBERO_PASSWORD,
    nombre: process.env.SEED_BARBERO_NOMBRE,
  }) : null;
  if (barbero?.email === admin.email) throw new Error('Admin y barbero deben tener emails diferentes.');

  const cuentas = [
    { ...admin, rol: 'administrador', nombre: null },
    ...(barbero ? [{ ...barbero, rol: 'barbero' }] : []),
  ];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const cuenta of cuentas) {
      const hash = await bcrypt.hash(cuenta.password, 10);
      const result = await client.query<{ id: string }>(
        `INSERT INTO usuarios (email, password_hash, rol)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id`,
        [cuenta.email, hash, cuenta.rol],
      );
      const usuario = result.rows[0];
      if (!usuario) {
        console.log(`[seed] Cuenta ${cuenta.rol} existente: sin cambios.`);
        continue;
      }
      if (cuenta.rol === 'barbero') {
        await client.query('INSERT INTO barberos (usuario_id, nombre) VALUES ($1, $2)', [usuario.id, cuenta.nombre]);
      }
      console.log(`[seed] Cuenta ${cuenta.rol} preparada.`);
    }
    await client.query('COMMIT');
    console.log('[seed] Cuentas guardadas.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

try {
  await seed();
} catch (error) {
  console.error('[seed] No se pudo completar el seed.', error instanceof Error ? error.message : 'Error desconocido');
  process.exitCode = 1;
} finally {
  await closePool();
}
