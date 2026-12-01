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

const datosAusencia = z.strictObject({
  revision: z.string().min(1).max(1000),
});

function idReserva(entrada: unknown) {
  const id = z.uuid().safeParse(entrada);
  if (!id.success) throw new AppError('La reserva ya no está disponible.', 404);
  return id.data;
}

function validarAusencia(reserva: Reserva) {
  if (reserva.estado !== 'confirmada') {
    throw new AppError('La reserva ya no está disponible para marcar ausencia. Revisá su estado actual.', 409);
  }
  if (reserva.inicio.getTime() + 10 * 60_000 > Date.now()) {
    throw new AppError('Podés marcar ausencia 10 minutos después del horario de inicio del turno.', 409);
  }
}

async function reservaParaAusencia(client: PoolClient, id: string, barbero: string) {
  const resultado = await client.query<Reserva>(`
    SELECT * FROM reservas WHERE id = $1 AND barbero_id = $2 FOR UPDATE
  `, [id, barbero]);
  const reserva = resultado.rows[0];
  if (!reserva) throw new AppError('La reserva ya no está disponible.', 404);
  validarAusencia(reserva);
  return reserva;
}

export const marcarAusenciaReservaBarbero: RequestHandler = async (req, res) => {
  const id = idReserva(req.params.id);
  const datos = datosAusencia.parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const barbero = await barberoDeAgenda(req, client, true);
    await bloquearClienteDeReserva(client, id, barbero);
    const reserva = await reservaParaAusencia(client, id, barbero);
    if (datos.revision !== revisionReservaBarbero(reserva)) {
      throw new AppError('La reserva cambió desde que abriste el detalle. Revisá sus datos actuales antes de confirmar la ausencia.', 409);
    }
    // La ausencia conserva la franja ocupada: solo la cancelación la libera.
    const ficha = await client.query('SELECT id FROM barberos WHERE id = $1 AND activo FOR UPDATE', [barbero]);
    if (!ficha.rowCount) throw new AppError('El barbero ya no está habilitado.', 403);
    const resultado = await client.query<{ id: string }>(`
      UPDATE reservas SET estado = 'ausente'
      WHERE id = $1 AND estado = 'confirmada' AND inicio + interval '10 minutes' <= clock_timestamp()
      RETURNING id
    `, [id]);
    if (!resultado.rowCount) {
      throw new AppError('Todavía no pasaron los 10 minutos de tolerancia o la reserva cambió de estado. Revisala antes de intentarlo nuevamente.', 409);
    }
    await client.query('COMMIT');
    res.json({ id: resultado.rows[0]!.id, mensaje: 'La reserva quedó marcada como ausente.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
