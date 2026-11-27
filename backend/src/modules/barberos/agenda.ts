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

const filtrosPanel = z.strictObject({
  periodo: z.enum(['hoy', 'semana', 'mes'], 'Elegí Hoy, Esta semana o Este mes.').default('hoy'),
});

interface ResumenPanel {
  desde: string;
  hasta: string;
  turno: {
    id: string; enCurso: boolean; fecha: string; inicio: string; fin: string; cliente: string; servicio: string;
  } | null;
  conReserva: number;
  sinReserva: number;
  importe: string;
  efectivo: string;
  transferencia: string;
  tarjeta: string;
  ausencias: number;
  cancelaciones: number;
}

export const consultarPanelBarbero: RequestHandler = async (req, res) => {
  const { periodo } = filtrosPanel.parse(req.query);
  // Un solo reloj y una sola instantánea para los límites, el turno y los indicadores.
  const { rows: [resumen] } = await pool.query<ResumenPanel>(`
    WITH contexto AS (
      SELECT id AS barbero_id, statement_timestamp() AS ahora,
        (statement_timestamp() AT TIME ZONE $2)::date AS hoy
      FROM barberos WHERE usuario_id = $1 AND activo
    ), fechas AS (
      SELECT *,
        CASE $3
          WHEN 'semana' THEN date_trunc('week', hoy::timestamp)::date
          WHEN 'mes' THEN date_trunc('month', hoy::timestamp)::date
          ELSE hoy
        END AS desde
      FROM contexto
    ), periodo AS (
      SELECT *, (desde + CASE $3
        WHEN 'semana' THEN interval '1 week'
        WHEN 'mes' THEN interval '1 month'
        ELSE interval '1 day'
      END)::date AS siguiente
      FROM fechas
    ), limites AS (
      SELECT *, desde::timestamp AT TIME ZONE $2 AS inicio_periodo,
        siguiente::timestamp AT TIME ZONE $2 AS fin_periodo
      FROM periodo
    )
    SELECT to_char(l.desde, 'YYYY-MM-DD') AS desde,
      to_char(l.siguiente - 1, 'YYYY-MM-DD') AS hasta, t.turno, a.*, estados.*
    FROM limites l
    CROSS JOIN LATERAL (
      SELECT count(*) FILTER (WHERE a.reserva_id IS NOT NULL)::int AS "conReserva",
        count(*) FILTER (WHERE a.reserva_id IS NULL)::int AS "sinReserva",
        coalesce(sum(c.importe), 0.00)::text AS importe,
        coalesce(sum(c.importe) FILTER (WHERE c.medio_pago = 'efectivo'), 0.00)::text AS efectivo,
        coalesce(sum(c.importe) FILTER (WHERE c.medio_pago = 'transferencia'), 0.00)::text AS transferencia,
        coalesce(sum(c.importe) FILTER (WHERE c.medio_pago = 'tarjeta'), 0.00)::text AS tarjeta
      FROM atenciones a LEFT JOIN cobros c ON c.atencion_id = a.id
      WHERE a.barbero_id = l.barbero_id AND a.fecha_atencion >= l.inicio_periodo
        AND a.fecha_atencion < l.fin_periodo
    ) a
    CROSS JOIN LATERAL (
      SELECT count(*) FILTER (WHERE estado = 'ausente')::int AS ausencias,
        count(*) FILTER (WHERE estado = 'cancelada')::int AS cancelaciones
      FROM reservas
      WHERE barbero_id = l.barbero_id AND estado IN ('ausente', 'cancelada')
        AND inicio >= l.inicio_periodo AND inicio < l.fin_periodo
    ) estados
    LEFT JOIN LATERAL (
      SELECT json_build_object(
        'id', r.id, 'enCurso', r.inicio <= l.ahora,
        'fecha', to_char(r.inicio AT TIME ZONE $2, 'YYYY-MM-DD'),
        'inicio', to_char(r.inicio AT TIME ZONE $2, 'HH24:MI'),
        'fin', to_char(r.fin AT TIME ZONE $2, 'HH24:MI'),
        'cliente', c.nombre, 'servicio', s.nombre
      ) AS turno
      FROM reservas r JOIN clientes c ON c.id = r.cliente_id
      JOIN servicios s ON s.id = r.servicio_reservado_id
      WHERE r.barbero_id = l.barbero_id AND r.estado = 'confirmada' AND r.fin > l.ahora
      ORDER BY r.inicio, r.id
      LIMIT 1
    ) t ON true
  `, [req.usuario!.id, zonaHoraria, periodo]);
  if (!resumen) throw new AppError('El barbero ya no está habilitado.', 403);

  const { desde, hasta, turno, conReserva, sinReserva, importe,
    efectivo, transferencia, tarjeta, ausencias, cancelaciones } = resumen;
  res.json({
    desde, hasta, turno,
    atenciones: { total: conReserva + sinReserva, conReserva, sinReserva },
    cobros: { total: importe, efectivo, transferencia, tarjeta },
    ausencias, cancelaciones,
  });
};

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
  // Turnos y bloqueos deben corresponder a la misma instantánea de la agenda.
  const { rows: [agenda] } = await pool.query(`
    WITH turnos AS (
      SELECT r.id, c.nombre AS cliente, s.nombre AS servicio, r.estado,
        to_char(r.inicio AT TIME ZONE $4, 'YYYY-MM-DD') AS fecha,
        to_char(r.inicio AT TIME ZONE $4, 'HH24:MI') AS inicio,
        to_char(r.fin AT TIME ZONE $4, 'HH24:MI') AS fin
      FROM reservas r JOIN barberos b ON b.id = r.barbero_id
      JOIN clientes c ON c.id = r.cliente_id JOIN servicios s ON s.id = r.servicio_reservado_id
      WHERE b.usuario_id = $1 AND r.estado <> 'cancelada'
        AND r.inicio >= ($2::date::timestamp AT TIME ZONE $4)
        AND r.inicio < (($2::date + $3::integer)::timestamp AT TIME ZONE $4)
    ), jornada AS (
      SELECT h.dia_semana, to_char(h.hora_inicio, 'HH24:MI') AS inicio,
        to_char(h.hora_fin, 'HH24:MI') AS fin
      FROM horarios_laborales h JOIN barberos b ON b.id = h.barbero_id
      WHERE b.usuario_id = $1
    ), bloqueos AS (
      SELECT bl.id, to_char(bl.inicio AT TIME ZONE $4, 'YYYY-MM-DD"T"HH24:MI') AS inicio,
        to_char(least(bl.fin, bl.levantado_en) AT TIME ZONE $4, 'YYYY-MM-DD"T"HH24:MI') AS fin,
        (bl.levantado_en IS NULL AND bl.fin > statement_timestamp()) AS puede_levantar
      FROM bloqueos_agenda bl JOIN barberos b ON b.id = bl.barbero_id
      WHERE b.usuario_id = $1 AND least(bl.fin, bl.levantado_en) > bl.inicio
        AND least(bl.fin, bl.levantado_en) > ($2::date::timestamp AT TIME ZONE $4)
        AND bl.inicio < (($2::date + $3::integer)::timestamp AT TIME ZONE $4)
    )
    SELECT coalesce((SELECT json_agg(t ORDER BY fecha, inicio, id) FROM turnos t), '[]') AS turnos,
      coalesce((SELECT json_agg(j ORDER BY dia_semana, inicio) FROM jornada j), '[]') AS jornada,
      coalesce((SELECT json_agg(b ORDER BY inicio, id) FROM bloqueos b), '[]') AS bloqueos
  `, [usuario, desde, dias, zonaHoraria]);
  res.json({ fecha: seleccion, desde, dias, vista, hoy, zonaHoraria, ...agenda });
};
