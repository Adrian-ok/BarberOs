import type { RequestHandler } from 'express';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import { revisionReservaBarbero } from './atenciones.js';
import { barberoDeAgenda, bloquearClienteDeReserva } from './barberos.service.js';

interface Reserva {
  id: string; cliente_id: string; barbero_id: string; servicio_reservado_id: string;
  inicio: Date; fin: Date; precio_referencia: string; estado: string;
}

const datosCancelacion = z.strictObject({
  motivo_cancelacion: z.string().trim().max(500, 'El motivo no puede superar los 500 caracteres.')
    .optional(),
  revision: z.string().min(1).max(1000),
});

function idReserva(entrada: unknown) {
  const id = z.uuid().safeParse(entrada);
  if (!id.success) throw new AppError('La reserva ya no está disponible.', 404);
  return id.data;
}

function validarCancelacion(reserva: Reserva) {
  if (reserva.estado !== 'confirmada') {
    throw new AppError('La reserva ya no está disponible para cancelar. Revisá su estado actual.', 409);
  }
  if (reserva.inicio.getTime() <= Date.now()) {
    throw new AppError('Solo podés cancelar antes de la hora de inicio del turno.', 409);
  }
}

async function reservaParaCancelar(client: PoolClient, id: string, barbero: string) {
  const resultado = await client.query<Reserva>(`
    SELECT * FROM reservas WHERE id = $1 AND barbero_id = $2 FOR UPDATE
  `, [id, barbero]);
  const reserva = resultado.rows[0];
  if (!reserva) throw new AppError('La reserva ya no está disponible.', 404);
  validarCancelacion(reserva);
  return reserva;
}

export const cancelarReservaBarbero: RequestHandler = async (req, res) => {
  const id = idReserva(req.params.id);
  const datos = datosCancelacion.parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const usuario = req.usuario!.id;
    const barbero = await barberoDeAgenda(req, client, true);
    await bloquearClienteDeReserva(client, id, barbero);
    const reserva = await reservaParaCancelar(client, id, barbero);
    if (datos.revision !== revisionReservaBarbero(reserva)) {
      throw new AppError('La reserva cambió desde que abriste el detalle. Revisá sus datos actuales antes de confirmar la cancelación.', 409);
    }
    const ficha = await client.query('SELECT id FROM barberos WHERE id = $1 AND activo FOR UPDATE', [barbero]);
    if (!ficha.rowCount) throw new AppError('El barbero ya no está habilitado.', 403);
    const motivo = datos.motivo_cancelacion || `Cancelada por el ${req.usuario!.rol}.`;
    const resultado = await client.query<{ id: string }>(`
      UPDATE reservas SET estado = 'cancelada', motivo_cancelacion = $2, cancelado_por = $3
      WHERE id = $1 AND estado = 'confirmada' AND inicio > clock_timestamp()
      RETURNING id
    `, [id, motivo, usuario]);
    if (!resultado.rowCount) {
      throw new AppError('El turno ya comenzó o cambió de estado. Revisá la reserva antes de intentarlo nuevamente.', 409);
    }
    await client.query('COMMIT');
    res.json({ id: resultado.rows[0]!.id, mensaje: 'La reserva fue cancelada. El horario quedó disponible.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
