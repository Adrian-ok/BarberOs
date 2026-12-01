import type { RequestHandler } from 'express';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import { calcularDias, fechaHoy, jornadasBarbero, ocupacionesReserva, zonaHoraria } from '../reservas/reservas.service.js';
import { revisionReservaBarbero } from './atenciones.js';
import { barberoDeAgenda, bloquearClienteDeReserva } from './barberos.service.js';

interface Reserva {
  id: string; estado: string; inicio: Date; fin: Date; precio_referencia: string;
  cliente_id: string; barbero_id: string; servicio_reservado_id: string;
  cliente_usuario_id: string; cliente: string; servicio: string;
  fecha: string; hora_inicio: string; hora_fin: string;
}

const datosReprogramacion = z.strictObject({
  fecha: z.iso.date('Elegí una fecha válida.'),
  hora: z.string().regex(/^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/, 'Elegí un horario válido.'),
  revision: z.string().min(1).max(1000),
});
const mensajeServicio = 'No se puede reprogramar porque el servicio ya no está habilitado para este barbero. Se conserva el turno original.';

function idReserva(entrada: unknown) {
  const id = z.uuid().safeParse(entrada);
  if (!id.success) throw new AppError('La reserva ya no está disponible.', 404);
  return id.data;
}

function validarPlazo(reserva: Reserva) {
  if (reserva.estado !== 'confirmada' || reserva.inicio.getTime() <= Date.now()) {
    throw new AppError('Solo podés reprogramar una reserva confirmada antes de su hora de inicio. Se conserva el turno original.', 409);
  }
}

async function reservaParaReprogramar(client: PoolClient, id: string, barbero: string, bloquear = false) {
  const resultado = await client.query<Reserva>(`
    SELECT r.*, c.usuario_id AS cliente_usuario_id, c.nombre AS cliente, s.nombre AS servicio,
      to_char(r.inicio AT TIME ZONE $3, 'YYYY-MM-DD') AS fecha,
      to_char(r.inicio AT TIME ZONE $3, 'HH24:MI') AS hora_inicio,
      to_char(r.fin AT TIME ZONE $3, 'HH24:MI') AS hora_fin
    FROM reservas r
    JOIN clientes c ON c.id = r.cliente_id JOIN servicios s ON s.id = r.servicio_reservado_id
    WHERE r.id = $1 AND r.barbero_id = $2 ${bloquear ? 'FOR UPDATE OF r' : ''}
  `, [id, barbero, zonaHoraria]);
  const reserva = resultado.rows[0];
  if (!reserva) throw new AppError('La reserva ya no está disponible.', 404);
  validarPlazo(reserva);
  return reserva;
}

async function validarServicio(client: PoolClient, reserva: Reserva, bloquear = false) {
  const servicio = await client.query(`
    SELECT s.id FROM servicios s WHERE s.id = $1 AND s.activo AND EXISTS (
      SELECT 1 FROM barbero_servicios bs WHERE bs.servicio_id = s.id AND bs.barbero_id = $2
    ) ${bloquear ? 'FOR SHARE OF s' : ''}
  `, [reserva.servicio_reservado_id, reserva.barbero_id]);
  if (!servicio.rowCount) throw new AppError(mensajeServicio, 409);
}

async function diasDisponibles(client: PoolClient, reserva: Reserva) {
  const jornadas = await jornadasBarbero(client, reserva.barbero_id);
  const ahora = new Date();
  const ocupaciones = await ocupacionesReserva(client, reserva.barbero_id,
    reserva.cliente_usuario_id, ahora, reserva.id);
  return calcularDias(jornadas, (reserva.fin.getTime() - reserva.inicio.getTime()) / 60_000, ahora, ocupaciones);
}

export const opcionesReprogramacionBarbero: RequestHandler = async (req, res) => {
  const id = idReserva(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const barbero = await barberoDeAgenda(req, client);
    const reserva = await reservaParaReprogramar(client, id, barbero);
    await validarServicio(client, reserva);
    const dias = await diasDisponibles(client, reserva);
    validarPlazo(reserva);
    await client.query('COMMIT');
    res.json({ dias, hoy: fechaHoy(), zonaHoraria, reserva: {
      id: reserva.id, cliente: reserva.cliente, servicio: reserva.servicio,
      fecha: reserva.fecha, hora_inicio: reserva.hora_inicio, hora_fin: reserva.hora_fin,
      revision: revisionReservaBarbero(reserva),
    } });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const reprogramarReservaBarbero: RequestHandler = async (req, res) => {
  const id = idReserva(req.params.id);
  const datos = datosReprogramacion.parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const barberoId = await barberoDeAgenda(req, client, true);
    await bloquearClienteDeReserva(client, id, barberoId);
    const reserva = await reservaParaReprogramar(client, id, barberoId, true);
    if (datos.revision !== revisionReservaBarbero(reserva)) {
      throw new AppError('La reserva cambió desde que abriste el formulario. Cerralo y revisá sus datos antes de confirmar.', 409);
    }
    const barbero = await client.query(
      'SELECT id FROM barberos WHERE id = $1 AND activo FOR UPDATE', [reserva.barbero_id],
    );
    if (!barbero.rowCount) throw new AppError('El barbero ya no está habilitado.', 403);
    await validarServicio(client, reserva, true);
    const dias = await diasDisponibles(client, reserva);
    const hora = dias.find((dia) => dia.fecha === datos.fecha)?.horas.find((h) => h.inicio === datos.hora);
    if (!hora) throw new AppError('Ese horario ya no está disponible para el barbero o el cliente. Se conserva el turno original.', 409);
    if (datos.fecha === reserva.fecha && datos.hora === reserva.hora_inicio) {
      throw new AppError('Elegí una fecha u hora diferente de la reserva actual.', 409);
    }
    const inicio = `${datos.fecha}T${hora.inicio}:00-03:00`;
    const fin = `${datos.fecha}T${hora.fin}:00-03:00`;
    // El servicio, barbero, precio y duración originales no se toman del formulario.
    const resultado = await client.query(`
      UPDATE reservas SET inicio = $2, fin = $3
      WHERE id = $1 AND estado = 'confirmada' AND inicio > clock_timestamp()
        AND $2::timestamptz > clock_timestamp()
      RETURNING id
    `, [reserva.id, inicio, fin]);
    if (!resultado.rowCount) throw new AppError('El turno actual o el horario elegido ya comenzó. Se conserva el turno original.', 409);
    await client.query('COMMIT');
    res.json({ id: reserva.id, fecha: datos.fecha, mensaje: 'La reserva fue reprogramada.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
