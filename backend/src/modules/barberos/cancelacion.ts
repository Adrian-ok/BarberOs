import type { RequestHandler } from 'express';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import { revisionReservaBarbero } from './atenciones.js';

interface Reserva {
  id: string; cliente_id: string; barbero_id: string; servicio_reservado_id: string;
  inicio: Date; fin: Date; precio_referencia: string; estado: string;
}

const datosCancelacion = z.strictObject({
  motivo_cancelacion: z.string().trim().max(500, 'El motivo no puede superar los 500 caracteres.')
    .optional().transform((valor) => valor || 'Cancelada por el barbero.'),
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

async function reservaPropia(client: PoolClient, id: string, usuario: string) {
  const resultado = await client.query<Reserva>(`
    SELECT r.* FROM reservas r JOIN barberos b ON b.id = r.barbero_id
    WHERE r.id = $1 AND b.usuario_id = $2 FOR UPDATE OF r
  `, [id, usuario]);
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
    const cuenta = await client.query(
      "SELECT id FROM usuarios WHERE id = $1 AND activo AND rol = 'barbero' FOR SHARE", [usuario],
    );
    if (!cuenta.rowCount) throw new AppError('La cuenta ya no está habilitada.', 403);
    const propia = await client.query<{ cliente_id: string }>(`
      SELECT r.cliente_id FROM reservas r JOIN barberos b ON b.id = r.barbero_id
      WHERE r.id = $1 AND b.usuario_id = $2
    `, [id, usuario]);
    if (!propia.rows[0]) throw new AppError('La reserva ya no está disponible.', 404);
    // Mismo orden que reservas, reprogramaciones y atenciones: cuenta → cliente → reserva → barbero.
    await client.query('SELECT id FROM clientes WHERE id = $1 FOR UPDATE', [propia.rows[0].cliente_id]);
    const reserva = await reservaPropia(client, id, usuario);
    if (datos.revision !== revisionReservaBarbero(reserva)) {
      throw new AppError('La reserva cambió desde que abriste el detalle. Revisá sus datos actuales antes de confirmar la cancelación.', 409);
    }
    // Se permite cancelar aunque la ficha o el servicio hayan sido desactivados.
    await client.query('SELECT id FROM barberos WHERE id = $1 FOR UPDATE', [reserva.barbero_id]);
    const resultado = await client.query<{ id: string }>(`
      UPDATE reservas SET estado = 'cancelada', motivo_cancelacion = $2, cancelado_por = $3
      WHERE id = $1 AND estado = 'confirmada' AND inicio > clock_timestamp()
      RETURNING id
    `, [id, datos.motivo_cancelacion, usuario]);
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
