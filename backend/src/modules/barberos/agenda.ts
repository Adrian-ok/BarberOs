import type { RequestHandler } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { fechaHoy, zonaHoraria } from '../reservas/reservas.service.js';
import { AppError } from '../../utils/app-error.js';
import { revisionReservaBarbero } from './atenciones.js';
import { barberoDeAgenda } from './barberos.service.js';

const filtros = z.strictObject({
  fecha: z.iso.date('Elegí una fecha válida.').refine((fecha) => fecha >= '0001-01-01', 'Elegí una fecha válida.').optional(),
  vista: z.enum(['dia', 'semana'], 'Elegí la vista diaria o semanal.').default('dia'),
});

const filtrosPanel = z.strictObject({
  periodo: z.enum(['hoy', 'semana', 'mes'], 'Elegí Día, Semana o Mes.').default('hoy'),
  fecha: filtros.shape.fecha,
});

function consultarRangoPanel(query: unknown) {
  const { periodo, fecha } = filtrosPanel.parse(query);
  const ahora = new Date();
  const hoy = fechaHoy(ahora);
  if (fecha && fecha > hoy) throw new AppError('Elegí una fecha de hoy o anterior.', 400);
  const unidad = { hoy: 'day', semana: 'week', mes: 'month' }[periodo];
  return { ahora, parametros: [unidad, zonaHoraria, fecha ?? hoy, hoy] };
}

const rangoPanelSql = `
  fechas AS (
    SELECT date_trunc($1, $3::date::timestamp) AS desde, ('1 ' || $1)::interval AS paso
  ), rango AS (
    SELECT desde, desde - paso AS anterior, desde + paso AS siguiente,
      desde AT TIME ZONE $2 AS inicio, (desde + paso) AT TIME ZONE $2 AS fin
    FROM fechas
  )
`;

const columnasRangoPanel = `
  to_char(r.desde, 'YYYY-MM-DD') AS desde,
  to_char(r.siguiente - interval '1 day', 'YYYY-MM-DD') AS hasta,
  CASE WHEN r.anterior >= date '0001-01-01' THEN to_char(r.anterior, 'YYYY-MM-DD') END AS anterior,
  CASE WHEN r.siguiente <= $4::date THEN to_char(r.siguiente, 'YYYY-MM-DD') END AS siguiente
`;

interface ResumenPanelBarbero {
  desde: string;
  hasta: string;
  anterior: string | null;
  siguiente: string | null;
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
  const { ahora, parametros } = consultarRangoPanel(req.query);
  const { rows: [resumen] } = await pool.query<ResumenPanelBarbero>(`
    WITH ${rangoPanelSql}
    SELECT ${columnasRangoPanel}, t.turno, a.*, estados.*
    FROM rango r CROSS JOIN barberos b
    CROSS JOIN LATERAL (
      SELECT count(*) FILTER (WHERE a.reserva_id IS NOT NULL)::int AS "conReserva",
        count(*) FILTER (WHERE a.reserva_id IS NULL)::int AS "sinReserva",
        coalesce(sum(c.importe), 0.00)::text AS importe,
        coalesce(sum(c.importe) FILTER (WHERE c.medio_pago = 'efectivo'), 0.00)::text AS efectivo,
        coalesce(sum(c.importe) FILTER (WHERE c.medio_pago = 'transferencia'), 0.00)::text AS transferencia,
        coalesce(sum(c.importe) FILTER (WHERE c.medio_pago = 'tarjeta'), 0.00)::text AS tarjeta
      FROM atenciones a LEFT JOIN cobros c ON c.atencion_id = a.id
      WHERE a.barbero_id = b.id AND a.fecha_atencion >= r.inicio AND a.fecha_atencion < r.fin
    ) a
    CROSS JOIN LATERAL (
      SELECT count(*) FILTER (WHERE estado = 'ausente')::int AS ausencias,
        count(*) FILTER (WHERE estado = 'cancelada')::int AS cancelaciones
      FROM reservas
      WHERE barbero_id = b.id AND estado IN ('ausente', 'cancelada')
        AND inicio >= r.inicio AND inicio < r.fin
    ) estados
    LEFT JOIN LATERAL (
      SELECT json_build_object(
        'id', reserva.id, 'enCurso', reserva.inicio <= $6::timestamptz,
        'fecha', to_char(reserva.inicio AT TIME ZONE $2, 'YYYY-MM-DD'),
        'inicio', to_char(reserva.inicio AT TIME ZONE $2, 'HH24:MI'),
        'fin', to_char(reserva.fin AT TIME ZONE $2, 'HH24:MI'),
        'cliente', c.nombre, 'servicio', s.nombre
      ) AS turno
      FROM reservas reserva JOIN clientes c ON c.id = reserva.cliente_id
      JOIN servicios s ON s.id = reserva.servicio_reservado_id
      WHERE reserva.barbero_id = b.id AND reserva.estado = 'confirmada' AND reserva.fin > $6::timestamptz
      ORDER BY reserva.inicio, reserva.id
      LIMIT 1
    ) t ON true
    WHERE b.usuario_id = $5 AND b.activo
  `, [...parametros, req.usuario!.id, ahora]);
  if (!resumen) throw new AppError('El barbero ya no está habilitado.', 403);

  const { desde, hasta, anterior, siguiente, turno, conReserva, sinReserva, importe,
    efectivo, transferencia, tarjeta, ausencias, cancelaciones } = resumen;
  res.json({
    desde, hasta, anterior, siguiente, turno,
    atenciones: { total: conReserva + sinReserva, conReserva, sinReserva },
    cobros: { total: importe, efectivo, transferencia, tarjeta },
    ausencias, cancelaciones,
  });
};

export const consultarPanelAdmin: RequestHandler = async (req, res) => {
  const { parametros } = consultarRangoPanel(req.query);
  const { rows: [panel] } = await pool.query(`
    WITH ${rangoPanelSql}, actividad AS (
      SELECT a.barbero_id, a.reserva_id, c.importe, c.medio_pago
      FROM atenciones a LEFT JOIN cobros c ON c.atencion_id = a.id CROSS JOIN rango r
      WHERE a.fecha_atencion >= r.inicio AND a.fecha_atencion < r.fin
    ), por_barbero AS (
      SELECT b.id, b.nombre, count(*)::int AS atenciones, coalesce(sum(a.importe), 0) AS importe
      FROM actividad a JOIN barberos b ON b.id = a.barbero_id GROUP BY b.id
    )
    SELECT ${columnasRangoPanel},
      (SELECT count(*)::int FROM barberos b JOIN usuarios u ON u.id = b.usuario_id
       WHERE b.activo AND u.activo AND u.rol = 'barbero') AS "barberosHabilitados",
      (SELECT json_build_object(
        'total', count(*), 'conReserva', count(reserva_id), 'sinReserva', count(*) - count(reserva_id)
      ) FROM actividad) AS atenciones,
      (SELECT json_build_object(
        'total', coalesce(sum(importe), 0)::text,
        'efectivo', coalesce(sum(importe) FILTER (WHERE medio_pago = 'efectivo'), 0)::text,
        'transferencia', coalesce(sum(importe) FILTER (WHERE medio_pago = 'transferencia'), 0)::text,
        'tarjeta', coalesce(sum(importe) FILTER (WHERE medio_pago = 'tarjeta'), 0)::text
      ) FROM actividad) AS cobros,
      (SELECT json_build_object(
        'confirmada', count(*) FILTER (WHERE estado = 'confirmada'),
        'atendida', count(*) FILTER (WHERE estado = 'atendida'),
        'ausente', count(*) FILTER (WHERE estado = 'ausente'),
        'cancelada', count(*) FILTER (WHERE estado = 'cancelada')
      ) FROM reservas t WHERE t.inicio >= r.inicio AND t.inicio < r.fin) AS reservas,
      (SELECT coalesce(json_agg(json_build_object(
        'id', id, 'nombre', nombre, 'atenciones', atenciones, 'importe', importe::text
      ) ORDER BY importe DESC, lower(nombre), id), '[]') FROM por_barbero) AS "porBarbero"
    FROM rango r
  `, parametros);
  res.json(panel);
};

export const consultarReservaBarbero: RequestHandler = async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  const noDisponible = () => new AppError('La reserva ya no está disponible.', 404);
  if (!id.success) throw noDisponible();
  const barbero = await barberoDeAgenda(req);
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
    WHERE r.id = $1 AND b.id = $2 AND r.estado <> 'cancelada'
  `, [id.data, barbero, zonaHoraria]);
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
  const barbero = await barberoDeAgenda(req);
  // Turnos y bloqueos deben corresponder a la misma instantánea de la agenda.
  const { rows: [agenda] } = await pool.query(`
    WITH turnos AS (
      SELECT r.id, c.nombre AS cliente, s.nombre AS servicio, r.estado,
        to_char(r.inicio AT TIME ZONE $4, 'YYYY-MM-DD') AS fecha,
        to_char(r.inicio AT TIME ZONE $4, 'HH24:MI') AS inicio,
        to_char(r.fin AT TIME ZONE $4, 'HH24:MI') AS fin
      FROM reservas r
      JOIN clientes c ON c.id = r.cliente_id JOIN servicios s ON s.id = r.servicio_reservado_id
      WHERE r.barbero_id = $1 AND r.estado <> 'cancelada'
        AND r.inicio >= ($2::date::timestamp AT TIME ZONE $4)
        AND r.inicio < (($2::date + $3::integer)::timestamp AT TIME ZONE $4)
    ), jornada AS (
      SELECT h.dia_semana, to_char(h.hora_inicio, 'HH24:MI') AS inicio,
        to_char(h.hora_fin, 'HH24:MI') AS fin
      FROM horarios_laborales h WHERE h.barbero_id = $1
    ), bloqueos AS (
      SELECT bl.id, to_char(bl.inicio AT TIME ZONE $4, 'YYYY-MM-DD"T"HH24:MI') AS inicio,
        to_char(least(bl.fin, bl.levantado_en) AT TIME ZONE $4, 'YYYY-MM-DD"T"HH24:MI') AS fin,
        (bl.levantado_en IS NULL AND bl.fin > statement_timestamp()) AS puede_levantar
      FROM bloqueos_agenda bl
      WHERE bl.barbero_id = $1 AND least(bl.fin, bl.levantado_en) > bl.inicio
        AND least(bl.fin, bl.levantado_en) > ($2::date::timestamp AT TIME ZONE $4)
        AND bl.inicio < (($2::date + $3::integer)::timestamp AT TIME ZONE $4)
    )
    SELECT coalesce((SELECT json_agg(t ORDER BY fecha, inicio, id) FROM turnos t), '[]') AS turnos,
      coalesce((SELECT json_agg(j ORDER BY dia_semana, inicio) FROM jornada j), '[]') AS jornada,
      coalesce((SELECT json_agg(b ORDER BY inicio, id) FROM bloqueos b), '[]') AS bloqueos
  `, [barbero, desde, dias, zonaHoraria]);
  res.json({ fecha: seleccion, desde, dias, vista, hoy, zonaHoraria, ...agenda });
};
