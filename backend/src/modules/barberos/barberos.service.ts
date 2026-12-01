import type { PoolClient } from 'pg';
import type { Request } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import type { FiltrosBarberos, JornadaBarbero } from './barberos.schemas.js';

interface Barbero {
  id: string;
  usuario_id: string;
  nombre: string;
  email: string;
  activo: boolean;
}
interface BarberoListado extends Barbero {
  servicios_habilitados: number;
  dias_laborales: number;
}
interface ServicioBarbero {
  id: string;
  nombre: string;
  activo: boolean;
  asignado: boolean;
}
interface HorarioLaboral {
  id: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
}

const selectBarbero = `SELECT b.id, b.usuario_id, b.nombre, u.email,
  (b.activo AND u.activo) AS activo FROM barberos b
  JOIN usuarios u ON u.id = b.usuario_id WHERE u.rol = 'barbero'`;

export async function opcionesAgenda() {
  const { rows } = await pool.query<{ id: string; nombre: string }>(`
    SELECT b.id, b.nombre FROM barberos b JOIN usuarios u ON u.id = b.usuario_id
    WHERE b.activo AND u.activo AND u.rol = 'barbero' ORDER BY lower(b.nombre), b.id
  `);
  return rows;
}

export async function opcionesHistorial() {
  const { rows } = await pool.query<Pick<Barbero, 'id' | 'nombre' | 'activo'>>(`
    SELECT b.id, b.nombre, (b.activo AND u.activo) AS activo
    FROM barberos b JOIN usuarios u ON u.id = b.usuario_id
    WHERE u.rol = 'barbero' ORDER BY lower(b.nombre), b.id
  `);
  return rows;
}

// El actor siempre es el de la sesión. El barbero del turno solo se elige en rutas administrativas.
export async function barberoDeAgenda(req: Request, db: Pick<PoolClient, 'query'> = pool, escritura = false) {
  const actor = req.usuario!;
  const admin = actor.rol === 'administrador';
  if (!admin && actor.rol !== 'barbero') throw new AppError('No tenés permiso para acceder.', 403);
  const clave = admin ? req.params.barberoId : actor.id;
  if (!z.uuid().safeParse(clave).success) throw new AppError('El barbero no está disponible.', 404);
  if (escritura) {
    const cuenta = await db.query('SELECT id FROM usuarios WHERE id = $1 AND activo AND rol = $2 FOR SHARE',
      [actor.id, actor.rol]);
    if (!cuenta.rowCount) throw new AppError('La cuenta ya no está habilitada.', 403);
  }
  const { rows } = await db.query<{ id: string }>(`
    SELECT b.id FROM barberos b JOIN usuarios u ON u.id = b.usuario_id
    WHERE ${admin ? 'b.id' : 'b.usuario_id'} = $1 AND b.activo AND u.activo AND u.rol = 'barbero'
    ${escritura ? 'FOR SHARE OF u' : ''}
  `, [clave]);
  if (!rows[0]) throw new AppError('El barbero no está disponible.', 404);
  return rows[0].id;
}

export async function bloquearClienteDeReserva(client: PoolClient, id: string, barbero: string) {
  const cliente = await client.query(`
    SELECT c.id FROM clientes c JOIN reservas r ON r.cliente_id = c.id
    WHERE r.id = $1 AND r.barbero_id = $2 FOR UPDATE OF c
  `, [id, barbero]);
  if (!cliente.rowCount) throw new AppError('La reserva ya no está disponible.', 404);
}

async function transaccion<T>(operacion: (client: PoolClient) => Promise<T>, lectura = false): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query(lectura ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN');
    const resultado = await operacion(client);
    await client.query('COMMIT');
    return resultado;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listarBarberos(filtros: FiltrosBarberos) {
  return transaccion(async (client) => {
    const busqueda = filtros.busqueda ? `%${filtros.busqueda.replace(/[\\%_]/g, '\\$&')}%` : '';
    const valores = [busqueda, filtros.estado];
    const desde = `FROM barberos b JOIN usuarios u ON u.id = b.usuario_id
      WHERE u.rol = 'barbero'
        AND ($1::text = '' OR b.nombre ILIKE $1 OR u.email ILIKE $1)
        AND ($2::text = '' OR (b.activo AND u.activo) = ($2 = 'activo'))`;
    const conteo = await client.query<{ total: number }>(`SELECT COUNT(*)::int AS total ${desde}`, valores);
    const total = conteo.rows[0]!.total;
    const porPagina = 10;
    const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
    const pagina = Math.min(filtros.pagina, totalPaginas);
    const result = await client.query<BarberoListado>(`
      SELECT b.id, b.usuario_id, b.nombre, u.email, (b.activo AND u.activo) AS activo,
        (SELECT COUNT(*)::int FROM barbero_servicios bs JOIN servicios s ON s.id = bs.servicio_id
          WHERE bs.barbero_id = b.id AND s.activo) AS servicios_habilitados,
        (SELECT COUNT(DISTINCT h.dia_semana)::int FROM horarios_laborales h
          WHERE h.barbero_id = b.id) AS dias_laborales
      ${desde} ORDER BY lower(b.nombre), b.id LIMIT $3 OFFSET $4
    `, [...valores, porPagina, (pagina - 1) * porPagina]);
    return { barberos: result.rows, paginacion: { pagina, porPagina, total, totalPaginas } };
  }, true);
}

export async function detalleBarbero(id: string) {
  return transaccion(async (client) => {
    const resultado = await client.query<Barbero>(`${selectBarbero} AND b.id = $1`, [id]);
    const barbero = resultado.rows[0];
    if (!barbero) throw new AppError('El barbero no existe.', 404);
    const servicios = await client.query<ServicioBarbero>(`
      SELECT s.id, s.nombre, s.activo, (bs.servicio_id IS NOT NULL) AS asignado
      FROM servicios s LEFT JOIN barbero_servicios bs ON bs.servicio_id = s.id AND bs.barbero_id = $1
      WHERE s.activo OR bs.servicio_id IS NOT NULL ORDER BY lower(s.nombre), s.id
    `, [id]);
    const horarios = await client.query<HorarioLaboral>(`
      SELECT id, dia_semana, to_char(hora_inicio, 'HH24:MI') AS hora_inicio,
        to_char(hora_fin, 'HH24:MI') AS hora_fin
      FROM horarios_laborales WHERE barbero_id = $1 ORDER BY dia_semana, hora_inicio
    `, [id]);
    return { barbero, servicios: servicios.rows, horarios: horarios.rows };
  }, true);
}

async function bloquearBarbero(client: PoolClient, id: string) {
  const result = await client.query(`${selectBarbero} AND b.id = $1 FOR UPDATE OF b`, [id]);
  if (!result.rowCount) throw new AppError('El barbero no existe.', 404);
}

export async function guardarServicios(id: string, servicios: string[]): Promise<void> {
  await transaccion(async (client) => {
    await bloquearBarbero(client, id);
    // Bloquear el catálogo evita asignar un servicio que se desactiva durante el guardado.
    const catalogo = await client.query<{ id: string; activo: boolean }>(
      'SELECT id, activo FROM servicios WHERE id = ANY($1::uuid[]) ORDER BY id FOR SHARE', [servicios],
    );
    const actuales = await client.query<{ servicio_id: string }>(
      'SELECT servicio_id FROM barbero_servicios WHERE barbero_id = $1', [id],
    );
    const asignados = new Set(actuales.rows.map((fila) => fila.servicio_id));
    if (catalogo.rows.length !== servicios.length || catalogo.rows.some((s) => !s.activo && !asignados.has(s.id))) {
      throw new AppError('Solo podés añadir servicios activos. Recargá la ficha para revisar el catálogo.', 409);
    }
    await client.query('DELETE FROM barbero_servicios WHERE barbero_id = $1', [id]);
    await client.query(`INSERT INTO barbero_servicios (barbero_id, servicio_id)
      SELECT $1, unnest($2::uuid[])`, [id, servicios]);
  });
}

export async function guardarJornada(id: string, jornada: JornadaBarbero): Promise<void> {
  await transaccion(async (client) => {
    await bloquearBarbero(client, id);
    await client.query('DELETE FROM horarios_laborales WHERE barbero_id = $1 AND dia_semana = $2', [id, jornada.dia_semana]);
    for (const bloque of jornada.bloques) {
      await client.query(`INSERT INTO horarios_laborales (barbero_id, dia_semana, hora_inicio, hora_fin)
        VALUES ($1, $2, $3, $4)`, [id, jornada.dia_semana, bloque.hora_inicio, bloque.hora_fin]);
    }
  });
}
