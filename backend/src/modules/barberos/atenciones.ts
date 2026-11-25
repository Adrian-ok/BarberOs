import type { RequestHandler } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';

interface ReservaAtencion {
  id: string; cliente_id: string; barbero_id: string; servicio_reservado_id: string;
  inicio: Date; fin: Date; precio_referencia: string; estado: string;
}

export function revisionReservaBarbero(reserva: ReservaAtencion) {
  return JSON.stringify([reserva.id, reserva.cliente_id, reserva.barbero_id,
    reserva.servicio_reservado_id, reserva.inicio.toISOString(), reserva.fin.toISOString(),
    reserva.precio_referencia, reserva.estado]);
}

const datosAtencion = z.strictObject({
  servicio: z.uuid('Elegí un servicio válido.').transform((id) => id.toLowerCase()),
  importe: z.string().trim().regex(/^(?:0|[1-9]\d{0,9})(?:[.,]\d{1,2})?$/,
    'Ingresá un importe entre 0 y 9999999999,99, con hasta dos decimales.')
    .transform((valor) => {
      const [entero, decimales = ''] = valor.replace(',', '.').split('.');
      return `${entero}.${decimales.padEnd(2, '0')}`;
    }),
  medio_pago: z.enum(['efectivo', 'transferencia', 'tarjeta'], 'Elegí un medio de pago válido.'),
  observacion: z.string().trim().max(500, 'El motivo no puede superar los 500 caracteres.').default(''),
  revision: z.string().min(1).max(1000),
});

export const registrarAtencion: RequestHandler = async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) throw new AppError('La reserva ya no está disponible.', 404);
  const datos = datosAtencion.parse(req.body);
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
    `, [id.data, usuario]);
    if (!propia.rows[0]) throw new AppError('La reserva ya no está disponible.', 404);
    // El mismo orden que reservas/cancelaciones: cuenta → cliente → reserva → barbero → servicio.
    await client.query('SELECT id FROM clientes WHERE id = $1 FOR UPDATE', [propia.rows[0].cliente_id]);
    const resultado = await client.query<ReservaAtencion>(`
      SELECT r.* FROM reservas r JOIN barberos b ON b.id = r.barbero_id
      WHERE r.id = $1 AND b.usuario_id = $2 FOR UPDATE OF r
    `, [id.data, usuario]);
    const reserva = resultado.rows[0];
    if (!reserva) throw new AppError('La reserva ya no está disponible.', 404);
    if (reserva.estado !== 'confirmada') {
      throw new AppError('Solo se puede registrar la atención de una reserva confirmada. Revisá su estado actual.', 409);
    }
    if (datos.revision !== revisionReservaBarbero(reserva)) {
      throw new AppError('La reserva cambió desde que abriste el formulario. Cerralo y revisá sus datos antes de confirmar.', 409);
    }
    const barbero = await client.query(
      'SELECT id FROM barberos WHERE id = $1 AND activo FOR UPDATE', [reserva.barbero_id],
    );
    if (!barbero.rowCount) throw new AppError('El barbero ya no está habilitado.', 403);
    const catalogo = await client.query<{ precio_referencia: string; activo: boolean }>(
      'SELECT precio_referencia, activo FROM servicios WHERE id = $1 FOR SHARE', [datos.servicio],
    );
    const servicio = catalogo.rows[0];
    const original = datos.servicio === reserva.servicio_reservado_id;
    if (!servicio) throw new AppError('El servicio ya no está disponible. Revisá la reserva.', 409);
    // Se puede cerrar el servicio reservado aunque después lo desactiven o desasignen.
    if (!original) {
      const asignado = await client.query(
        'SELECT 1 FROM barbero_servicios WHERE barbero_id = $1 AND servicio_id = $2',
        [reserva.barbero_id, datos.servicio],
      );
      if (!servicio.activo || !asignado.rowCount) {
        throw new AppError('El servicio ya no está habilitado para este barbero. Cerrá el formulario y revisá las opciones.', 409);
      }
    }
    const cambio = !original || datos.importe !== reserva.precio_referencia;
    if (cambio) z.object({ observacion: z.string().min(1, 'Indicá el motivo del cambio de servicio o importe.') })
      .parse({ observacion: datos.observacion });
    // Revalidar con el reloj del servidor después de esperar todos los bloqueos.
    const actualizada = await client.query(`
      UPDATE reservas SET estado = 'atendida'
      WHERE id = $1 AND estado = 'confirmada' AND inicio <= clock_timestamp()
      RETURNING id
    `, [reserva.id]);
    if (!actualizada.rowCount) throw new AppError('Podés confirmar la atención desde la hora de inicio del turno.', 409);
    const atencion = await client.query<{ id: string }>(`
      INSERT INTO atenciones (reserva_id, cliente_id, barbero_id, servicio_realizado_id,
        precio_referencia, observacion, registrado_por)
      VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id
    `, [reserva.id, reserva.cliente_id, reserva.barbero_id, datos.servicio,
      original ? reserva.precio_referencia : servicio.precio_referencia, cambio ? datos.observacion : null, usuario]);
    await client.query(`
      INSERT INTO cobros (atencion_id, importe, medio_pago, registrado_por) VALUES ($1, $2, $3, $4)
    `, [atencion.rows[0]!.id, datos.importe, datos.medio_pago, usuario]);
    await client.query('COMMIT');
    res.status(201).json({ id: atencion.rows[0]!.id, mensaje: 'Atención y cobro registrados.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
