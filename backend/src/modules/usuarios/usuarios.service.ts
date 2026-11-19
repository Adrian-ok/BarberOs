import bcrypt from 'bcryptjs';
import type { PoolClient } from 'pg';
import { pool, query } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import type { Rol, Usuario } from '../auth/auth.service.js';
import { editarUsuarioSchemas, type FiltrosUsuarios, type NuevoUsuario } from './usuarios.schemas.js';

interface UsuarioAdministrado extends Usuario {
  activo: boolean;
}

export async function listarUsuarios(filtros: FiltrosUsuarios) {
  const porPagina = 10;
  const nombre = "CASE WHEN u.rol = 'cliente' THEN c.nombre WHEN u.rol = 'barbero' THEN b.nombre END";
  const activo = "(u.activo AND (u.rol <> 'barbero' OR COALESCE(b.activo, false)))";
  const desde = `
    FROM usuarios u
    LEFT JOIN clientes c ON c.usuario_id = u.id
    LEFT JOIN barberos b ON b.usuario_id = u.id
    WHERE ($1::text = '' OR u.email ILIKE $1 OR (${nombre}) ILIKE $1)
      AND ($2::text = '' OR u.rol = $2)
      AND ($3::text = '' OR ${activo} = ($3 = 'habilitado'))
  `;
  const busqueda = filtros.busqueda ? `%${filtros.busqueda.replace(/[\\%_]/g, '\\$&')}%` : '';
  const valores = [busqueda, filtros.rol, filtros.estado];
  const client = await pool.connect();
  try {
    // El total y las filas deben corresponder a la misma instantánea de datos.
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const conteo = await client.query<{ total: number }>(`SELECT COUNT(*)::int AS total ${desde}`, valores);
    const total = conteo.rows[0]!.total;
    const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
    const pagina = Math.min(filtros.pagina, totalPaginas);
    const result = await client.query<UsuarioAdministrado>(`
      SELECT u.id, u.email, u.rol, ${nombre} AS nombre,
        CASE WHEN u.rol = 'cliente' THEN c.telefono END AS telefono,
        ${activo} AS activo
      ${desde}
      ORDER BY u.creado_en DESC, u.id
      LIMIT $4 OFFSET $5
    `, [...valores, porPagina, (pagina - 1) * porPagina]);
    await client.query('COMMIT');
    return { usuarios: result.rows, paginacion: { pagina, porPagina, total, totalPaginas } };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function transaccion(operacion: (client: PoolClient) => Promise<void>): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await operacion(client);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
      throw new AppError('Ya existe una cuenta con ese email.', 409);
    }
    throw error;
  } finally {
    client.release();
  }
}

async function bloquearUsuario(client: PoolClient, id: string): Promise<Rol> {
  const result = await client.query<{ rol: Rol }>('SELECT rol FROM usuarios WHERE id = $1 FOR UPDATE', [id]);
  if (!result.rows[0]) throw new AppError('El usuario no existe.', 404);
  return result.rows[0].rol;
}

export async function crearUsuario(datos: NuevoUsuario): Promise<void> {
  const hash = await bcrypt.hash(datos.password, 10);
  await transaccion(async (client) => {
    const result = await client.query<{ id: string }>(
      'INSERT INTO usuarios (email, password_hash, rol) VALUES ($1, $2, $3) RETURNING id',
      [datos.email, hash, datos.rol],
    );
    const id = result.rows[0]!.id;
    if (datos.rol === 'cliente') {
      await client.query('INSERT INTO clientes (usuario_id, nombre, telefono) VALUES ($1, $2, $3)', [id, datos.nombre, datos.telefono]);
    } else if (datos.rol === 'barbero') {
      await client.query('INSERT INTO barberos (usuario_id, nombre) VALUES ($1, $2)', [id, datos.nombre]);
    }
  });
}

export async function editarUsuario(id: string, entrada: unknown): Promise<void> {
  await transaccion(async (client) => {
    const rol = await bloquearUsuario(client, id);
    const datos = editarUsuarioSchemas[rol].parse(entrada);
    await client.query('UPDATE usuarios SET email = $1 WHERE id = $2', [datos.email, id]);
    if (rol === 'cliente' && 'nombre' in datos && 'telefono' in datos) {
      await client.query('UPDATE clientes SET nombre = $1, telefono = $2 WHERE usuario_id = $3', [datos.nombre, datos.telefono, id]);
    } else if (rol === 'barbero' && 'nombre' in datos) {
      await client.query('UPDATE barberos SET nombre = $1 WHERE usuario_id = $2', [datos.nombre, id]);
    }
  });
}

export async function cambiarEstado(id: string, activo: boolean, administradorId: string): Promise<void> {
  if (!activo && id === administradorId) throw new AppError('No podés deshabilitar tu propia cuenta.', 403);
  await transaccion(async (client) => {
    const rol = await bloquearUsuario(client, id);
    await client.query('UPDATE usuarios SET activo = $1 WHERE id = $2', [activo, id]);
    if (rol === 'barbero') {
      await client.query('UPDATE barberos SET activo = $1 WHERE usuario_id = $2', [activo, id]);
    }
  });
}

export async function cambiarClave(id: string, password: string): Promise<void> {
  const hash = await bcrypt.hash(password, 10);
  const result = await query('UPDATE usuarios SET password_hash = $1 WHERE id = $2', [hash, id]);
  if (!result.rowCount) throw new AppError('El usuario no existe.', 404);
}
