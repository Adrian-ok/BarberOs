import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import { zonaHoraria } from '../reservas/reservas.service.js';

const motivo = 'Ausencia / cierre';
const fechaHora = z.iso.datetime({ local: true, precision: -1 }).length(16).refine(v => v >= '0001');
const periodo = z.strictObject({ inicio: fechaHora, fin: fechaHora });
const confirmacion = periodo.extend({ revision: z.string().regex(/^[a-f0-9]{64}$/) });
type Periodo = z.infer<typeof periodo>;

async function impacto(client: PoolClient, barbero: string, { inicio, fin }: Periodo, bloquear: boolean) {
  if (fin <= inicio) throw new AppError('El fin debe ser posterior al inicio del bloqueo.', 400);
  const valores = [barbero, inicio, fin, zonaHoraria];
  const desde = '($2::timestamp AT TIME ZONE $4)', hasta = '($3::timestamp AT TIME ZONE $4)';
  const existentes = await client.query(`
    SELECT to_char(inicio AT TIME ZONE $4, 'DD/MM/YYYY HH24:MI') AS inicio,
      to_char(fin AT TIME ZONE $4, 'DD/MM/YYYY HH24:MI') AS fin
    FROM bloqueos_agenda bl WHERE barbero_id = $1 AND levantado_en IS NULL AND inicio < ${hasta} AND fin > ${desde}
    ORDER BY bl.inicio LIMIT 1
  `, valores);
  const existente = existentes.rows[0];
  if (existente) throw new AppError(`Ya tenés un bloqueo del ${existente.inicio} al ${existente.fin}. Ajustá el período.`, 409);
  // Una reprogramación puede tener la reserva tomada antes de esperar al barbero.
  // NOWAIT evita esperas cruzadas y obliga a revisar el impacto si está cambiando.
  const turnos = await client.query<{
    id: string; cliente_id: string; servicio_reservado_id: string; cliente: string; servicio: string;
    inicio: string; fin: string; en_curso: boolean;
  }>(`
    SELECT r.id, r.cliente_id, r.servicio_reservado_id, c.nombre AS cliente, s.nombre AS servicio,
      to_char(r.inicio AT TIME ZONE $4, 'YYYY-MM-DD"T"HH24:MI') AS inicio,
      to_char(r.fin AT TIME ZONE $4, 'YYYY-MM-DD"T"HH24:MI') AS fin,
      r.inicio <= clock_timestamp() AS en_curso
    FROM reservas r JOIN clientes c ON c.id = r.cliente_id JOIN servicios s ON s.id = r.servicio_reservado_id
    WHERE r.barbero_id = $1 AND r.estado = 'confirmada' AND r.inicio < ${hasta} AND r.fin > ${desde}
      AND r.fin > statement_timestamp()
    ORDER BY r.inicio, r.id ${bloquear ? 'FOR UPDATE OF r NOWAIT' : ''}
  `, valores);
  const iniciado = turnos.rows.find(t => t.en_curso);
  if (iniciado) throw new AppError(`Hay un turno iniciado que termina a las ${iniciado.fin.slice(11)}. Ajustá el inicio del bloqueo.`, 409);
  const reloj = await client.query('SELECT ($1::timestamp AT TIME ZONE $2) > clock_timestamp() AS futuro', [inicio, zonaHoraria]);
  if (!reloj.rows[0].futuro) throw new AppError('Elegí un inicio de bloqueo futuro.', 409);
  const revision = createHash('sha256').update(JSON.stringify([barbero, inicio, fin, turnos.rows])).digest('hex');
  return { inicio, fin, revision, reservas: turnos.rows.map(({ id, inicio, fin, cliente, servicio }) =>
    ({ id, inicio, fin, cliente, servicio })) };
}

async function conBarbero<T>(usuario: string, escritura: boolean, operacion: (client: PoolClient, barbero: string) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query(escritura ? 'BEGIN' : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const cuenta = await client.query(`SELECT id FROM usuarios WHERE id = $1 AND activo AND rol = 'barbero'
      ${escritura ? 'FOR SHARE' : ''}`, [usuario]);
    if (!cuenta.rowCount) throw new AppError('La cuenta ya no está habilitada.', 403);
    const ficha = await client.query(`SELECT id FROM barberos WHERE usuario_id = $1 AND activo
      ${escritura ? 'FOR UPDATE' : ''}`, [usuario]);
    if (!ficha.rowCount) throw new AppError('El barbero ya no está habilitado.', 403);
    const resultado = await operacion(client, ficha.rows[0].id);
    await client.query('COMMIT');
    return resultado;
  } catch (error) {
    await client.query('ROLLBACK');
    if (error instanceof Error && 'code' in error && error.code === '55P03') {
      throw new AppError('Una reserva está cambiando. Volvé a revisar el período.', 409);
    }
    throw error;
  } finally {
    client.release();
  }
}

export const previsualizarBloqueo: RequestHandler = async (req, res) => {
  const datos = periodo.parse(req.body);
  const previa = await conBarbero(req.usuario!.id, false, (client, barbero) => impacto(client, barbero, datos, false));
  res.json({ previa });
};

export const crearBloqueo: RequestHandler = async (req, res) => {
  const datos = confirmacion.parse(req.body);
  const usuario = req.usuario!.id;
  const resultado = await conBarbero(usuario, true, async (client, barbero) => {
    const previa = await impacto(client, barbero, datos, true);
    if (previa.revision !== datos.revision) return { previa };
    const insertado = await client.query(`
      INSERT INTO bloqueos_agenda (barbero_id, inicio, fin, motivo, creado_por)
      SELECT $1, $2::timestamp AT TIME ZONE $6, $3::timestamp AT TIME ZONE $6, $4, $5
      WHERE ($2::timestamp AT TIME ZONE $6) > clock_timestamp() RETURNING id
    `, [barbero, datos.inicio, datos.fin, motivo, usuario, zonaHoraria]);
    if (!insertado.rowCount) throw new AppError('El inicio elegido ya pasó. Ajustá el período.', 409);
    const ids = previa.reservas.map(t => t.id);
    const cambios = await client.query(`
      UPDATE reservas SET estado = 'cancelada', motivo_cancelacion = $2, cancelado_por = $3
      WHERE id = ANY($1::uuid[]) AND estado = 'confirmada' AND inicio > clock_timestamp()
    `, [ids, motivo, usuario]);
    if (cambios.rowCount !== ids.length) throw new AppError('Un turno ya comenzó. Volvé a revisar el período.', 409);
    return { id: insertado.rows[0].id, canceladas: ids.length };
  });
  if (resultado.previa) {
    res.status(409).json({ previa: resultado.previa, error: { message: 'Las reservas cambiaron. Revisá la lista actualizada antes de confirmar.' } });
  } else res.status(201).json(resultado);
};

export const levantarBloqueo: RequestHandler = async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  await conBarbero(req.usuario!.id, true, async (client, barbero) => {
    const cambio = await client.query(`
      UPDATE bloqueos_agenda SET levantado_en = clock_timestamp()
      WHERE id = $1 AND barbero_id = $2 AND levantado_en IS NULL AND fin > clock_timestamp()
    `, [id, barbero]);
    if (!cambio.rowCount) throw new AppError('El bloqueo ya no está disponible para levantar.', 404);
  });
  res.json({ id });
};
