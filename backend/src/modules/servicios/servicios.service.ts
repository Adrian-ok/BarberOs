import { pool, query } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import type { DatosServicio, FiltrosServicios } from './servicios.schemas.js';

interface Servicio {
  id: string;
  nombre: string;
  precio_referencia: string;
  duracion_minutos: number;
  activo: boolean;
}

export async function listarServicios(filtros: FiltrosServicios) {
  const porPagina = 10;
  const busqueda = filtros.busqueda ? `%${filtros.busqueda.replace(/[\\%_]/g, '\\$&')}%` : '';
  const valores = [busqueda, filtros.estado];
  const desde = `FROM servicios
    WHERE ($1::text = '' OR nombre ILIKE $1)
      AND ($2::text = '' OR activo = ($2 = 'activo'))`;
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const conteo = await client.query<{ total: number }>(`SELECT COUNT(*)::int AS total ${desde}`, valores);
    const total = conteo.rows[0]!.total;
    const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
    const pagina = Math.min(filtros.pagina, totalPaginas);
    const result = await client.query<Servicio>(`
      SELECT id, nombre, precio_referencia, duracion_minutos, activo
      ${desde}
      ORDER BY lower(nombre), id LIMIT $3 OFFSET $4
    `, [...valores, porPagina, (pagina - 1) * porPagina]);
    await client.query('COMMIT');
    return { servicios: result.rows, paginacion: { pagina, porPagina, total, totalPaginas } };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function comprobarDuplicado(error: unknown): never {
  if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
    throw new AppError('Ya existe un servicio con ese nombre, incluso si está inactivo. Podés editarlo o reactivarlo.', 409);
  }
  throw error;
}

export async function crearServicio(datos: DatosServicio): Promise<void> {
  try {
    await query('INSERT INTO servicios (nombre, precio_referencia, duracion_minutos) VALUES ($1, $2, $3)',
      [datos.nombre, datos.precio_referencia, datos.duracion_minutos]);
  } catch (error) {
    comprobarDuplicado(error);
  }
}

export async function editarServicio(id: string, datos: DatosServicio): Promise<void> {
  try {
    const result = await query(
      'UPDATE servicios SET nombre = $1, precio_referencia = $2, duracion_minutos = $3 WHERE id = $4',
      [datos.nombre, datos.precio_referencia, datos.duracion_minutos, id],
    );
    if (!result.rowCount) throw new AppError('El servicio no existe.', 404);
  } catch (error) {
    comprobarDuplicado(error);
  }
}

export async function cambiarEstadoServicio(id: string, activo: boolean): Promise<void> {
  const result = await query('UPDATE servicios SET activo = $1 WHERE id = $2', [activo, id]);
  if (!result.rowCount) throw new AppError('El servicio no existe.', 404);
}
