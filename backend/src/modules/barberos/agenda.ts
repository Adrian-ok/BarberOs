import type { RequestHandler } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { fechaHoy, zonaHoraria } from '../reservas/reservas.service.js';
import { AppError } from '../../utils/app-error.js';
import { revisionReservaBarbero } from './atenciones.js';

const filtros = z.strictObject({
  fecha: z.iso.date('Elegí una fecha válida.').refine((fecha) => fecha >= '0001-01-01', 'Elegí una fecha válida.').optional(),
  vista: z.enum(['dia', 'semana'], 'Elegí la vista diaria o semanal.').default('dia'),
});

export const consultarReservaBarbero: RequestHandler = async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  const noDisponible = () => new AppError('La reserva ya no está disponible.', 404);
  if (!id.success) throw noDisponible();
  const resultado = await pool.query(`
    SELECT r.id, r.estado, r.inicio, r.fin, r.cliente_id, r.barbero_id, r.servicio_reservado_id,
      c.nombre AS cliente, c.telefono AS cliente_telefono, uc.email AS cliente_email,
      b.nombre AS barbero, s.nombre AS servicio,
      to_char(r.inicio AT TIME ZONE $3, 'YYYY-MM-DD') AS fecha,
      to_char(r.inicio AT TIME ZONE $3, 'HH24:MI') AS hora_inicio,
      to_char(r.fin AT TIME ZONE $3, 'HH24:MI') AS hora_fin,
      (extract(epoch FROM (r.fin - r.inicio)) / 60)::integer AS duracion_minutos,
      r.precio_referencia,
      (r.estado = 'confirmada' AND r.inicio > clock_timestamp()) AS puede_reprogramar,
      (r.estado = 'confirmada' AND r.inicio > clock_timestamp()) AS puede_cancelar,
      (r.estado = 'confirmada' AND r.inicio + interval '10 minutes' <= clock_timestamp()) AS puede_marcar_ausencia
    FROM reservas r JOIN barberos b ON b.id = r.barbero_id
    JOIN clientes c ON c.id = r.cliente_id JOIN servicios s ON s.id = r.servicio_reservado_id
    JOIN usuarios uc ON uc.id = c.usuario_id
    WHERE r.id = $1 AND b.usuario_id = $2 AND r.estado <> 'cancelada'
  `, [id.data, req.usuario!.id, zonaHoraria]);
  if (!resultado.rows[0]) throw noDisponible();
  const fila = resultado.rows[0];
  const servicios = fila.estado === 'confirmada' ? await pool.query(`
    SELECT s.id, s.nombre,
      CASE WHEN s.id = $2 THEN $3::numeric(12,2) ELSE s.precio_referencia END AS precio_referencia
    FROM servicios s WHERE s.id = $2 OR (s.activo AND EXISTS (
      SELECT 1 FROM barbero_servicios bs WHERE bs.servicio_id = s.id AND bs.barbero_id = $1
    )) ORDER BY lower(s.nombre), s.id
  `, [fila.barbero_id, fila.servicio_reservado_id, fila.precio_referencia]) : { rows: [] };
  const { cliente_id, barbero_id, fin, ...reserva } = fila;
  res.json({ reserva: { ...reserva, revision: revisionReservaBarbero(fila) }, servicios: servicios.rows });
};

export const consultarAgenda: RequestHandler = async (req, res) => {
  const { fecha, vista } = filtros.parse(req.query);
  const hoy = fechaHoy();
  const seleccion = fecha ?? hoy;
  // Los límites son medianoches de la barbería; la semana comienza el lunes.
  const inicio = new Date(`${seleccion}T00:00:00Z`);
  if (vista === 'semana') inicio.setUTCDate(inicio.getUTCDate() - (inicio.getUTCDay() + 6) % 7);
  const desde = inicio.toISOString().slice(0, 10);
  const dias = vista === 'dia' ? 1 : 7;
  const usuario = req.usuario!.id;
  const [turnos, jornada] = await Promise.all([
    pool.query(`
      SELECT r.id, c.nombre AS cliente, s.nombre AS servicio, r.estado,
        to_char(r.inicio AT TIME ZONE $4, 'YYYY-MM-DD') AS fecha,
        to_char(r.inicio AT TIME ZONE $4, 'HH24:MI') AS inicio,
        to_char(r.fin AT TIME ZONE $4, 'HH24:MI') AS fin
      FROM reservas r JOIN barberos b ON b.id = r.barbero_id
      JOIN clientes c ON c.id = r.cliente_id JOIN servicios s ON s.id = r.servicio_reservado_id
      WHERE b.usuario_id = $1 AND r.estado <> 'cancelada'
        AND r.inicio >= ($2::date::timestamp AT TIME ZONE $4)
        AND r.inicio < (($2::date + $3::integer)::timestamp AT TIME ZONE $4)
      ORDER BY r.inicio, r.id
    `, [usuario, desde, dias, zonaHoraria]),
    pool.query(`
      SELECT h.dia_semana, to_char(h.hora_inicio, 'HH24:MI') AS inicio,
        to_char(h.hora_fin, 'HH24:MI') AS fin
      FROM horarios_laborales h JOIN barberos b ON b.id = h.barbero_id
      WHERE b.usuario_id = $1 ORDER BY h.dia_semana, h.hora_inicio
    `, [usuario]),
  ]);
  res.json({ fecha: seleccion, desde, dias, vista, hoy, zonaHoraria,
    turnos: turnos.rows, jornada: jornada.rows });
};
