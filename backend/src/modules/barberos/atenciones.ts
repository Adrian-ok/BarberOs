import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import { nombreSchema, telefonoSchema } from '../auth/auth.schemas.js';
import { serviciosActivosBarbero, zonaHoraria } from '../reservas/reservas.service.js';

interface ReservaAtencion {
  id: string; cliente_id: string; barbero_id: string; servicio_reservado_id: string;
  inicio: Date; fin: Date; precio_referencia: string; estado: string;
}

export function revisionReservaBarbero(reserva: ReservaAtencion) {
  return JSON.stringify([reserva.id, reserva.cliente_id, reserva.barbero_id,
    reserva.servicio_reservado_id, reserva.inicio.toISOString(), reserva.fin.toISOString(),
    reserva.precio_referencia, reserva.estado]);
}

const uuid = (mensaje: string) => z.uuid(mensaje).transform((id) => id.toLowerCase());
const datosCobro = {
  servicio: uuid('Elegí un servicio válido.'),
  importe: z.string().trim().regex(/^(?:0|[1-9]\d{0,9})(?:[.,]\d{1,2})?$/,
    'Ingresá un importe entre 0 y 9999999999,99, con hasta dos decimales.')
    .transform((valor) => {
      const [entero, decimales = ''] = valor.replace(',', '.').split('.');
      return `${entero}.${decimales.padEnd(2, '0')}`;
    }),
  medio_pago: z.enum(['efectivo', 'transferencia', 'tarjeta'], 'Elegí un medio de pago válido.'),
};

const datosAtencion = z.strictObject({
  ...datosCobro,
  observacion: z.string().trim().max(500, 'El motivo no puede superar los 500 caracteres.').default(''),
  revision: z.string().min(1).max(1000),
});

const momentoAtencion = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('ahora') }),
  z.strictObject({
    tipo: z.literal('anterior'),
    fecha: z.iso.date('Elegí una fecha válida.').refine((fecha) => fecha >= '0001-01-01', 'Elegí una fecha válida.'),
    hora: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Elegí una hora válida.'),
  }),
]);

const datosAtencionSinReserva = z.strictObject({
  ...datosCobro,
  solicitud: uuid('Volvé a abrir el formulario para registrar la atención.'),
  cliente: z.discriminatedUnion('tipo', [
    z.strictObject({ tipo: z.literal('registrado'), id: uuid('Elegí un cliente válido.') }),
    z.strictObject({ tipo: z.literal('ocasional'), nombre: nombreSchema, telefono: telefonoSchema }),
  ]),
  momento: momentoAtencion,
  revision_aviso: z.string().regex(/^[a-f0-9]{64}$/, 'Revisá el aviso de reservas antes de confirmar.').optional(),
});

async function guardarAtencionYCobro(client: PoolClient, datos: {
  reserva: string | null; cliente: string; barbero: string; servicio: string; referencia: string;
  observacion: string | null; usuario: string; importe: string; medio_pago: string;
  solicitud?: string; fechaAtencion?: Date; fechaCarga?: Date;
}) {
  const atencion = await client.query<{ id: string }>(`
    INSERT INTO atenciones (reserva_id, cliente_id, barbero_id, servicio_realizado_id,
      precio_referencia, observacion, registrado_por, solicitud_id, fecha_atencion)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, coalesce($9, now())) RETURNING id
  `, [datos.reserva, datos.cliente, datos.barbero, datos.servicio, datos.referencia, datos.observacion,
    datos.usuario, datos.solicitud ?? null, datos.fechaAtencion ?? null]);
  const id = atencion.rows[0]!.id;
  await client.query(`
    INSERT INTO cobros (atencion_id, importe, medio_pago, registrado_por, fecha)
    VALUES ($1, $2, $3, $4, coalesce($5, now()))
  `, [id, datos.importe, datos.medio_pago, datos.usuario, datos.fechaCarga ?? null]);
  return id;
}

const mensajeGuardado = 'Atención y cobro registrados.';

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
    const atencion = await guardarAtencionYCobro(client, {
      reserva: reserva.id, cliente: reserva.cliente_id, barbero: reserva.barbero_id,
      servicio: datos.servicio, referencia: original ? reserva.precio_referencia : servicio.precio_referencia,
      observacion: cambio ? datos.observacion : null, usuario, importe: datos.importe, medio_pago: datos.medio_pago,
    });
    await client.query('COMMIT');
    res.status(201).json({ id: atencion, mensaje: mensajeGuardado });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

async function relojAtencion(client: Pick<PoolClient, 'query'>, momento?: z.infer<typeof momentoAtencion>) {
  const elegida = momento?.tipo === 'anterior' ? `${momento.fecha}T${momento.hora}` : null;
  const resultado = await client.query<{ ahora: Date; fecha: Date; hoy: string; fecha_minima: string; valida: boolean }>(`
    WITH reloj AS (SELECT clock_timestamp() AS ahora),
    fechas AS (
      SELECT ahora, (ahora AT TIME ZONE $2)::date AS hoy,
        $1::timestamp AT TIME ZONE $2 AS elegida
      FROM reloj
    )
    SELECT ahora, coalesce(elegida, ahora) AS fecha, to_char(hoy, 'YYYY-MM-DD') AS hoy,
      to_char(hoy - 6, 'YYYY-MM-DD') AS fecha_minima,
      (elegida IS NULL OR ($1::date BETWEEN hoy - 6 AND hoy AND elegida <= ahora)) AS valida
    FROM fechas
  `, [elegida, zonaHoraria]);
  return resultado.rows[0]!;
}

async function avisoReservas(client: Pick<PoolClient, 'query'>, barbero: string, ahora: Date) {
  const resultado = await client.query<{
    id: string; inicio: Date; fin: Date; fecha: string; hora_inicio: string; hora_fin: string;
  }>(`
    SELECT id, inicio, fin, to_char(inicio AT TIME ZONE $3, 'YYYY-MM-DD') AS fecha,
      to_char(inicio AT TIME ZONE $3, 'HH24:MI') AS hora_inicio,
      to_char(fin AT TIME ZONE $3, 'HH24:MI') AS hora_fin
    FROM reservas
    WHERE barbero_id = $1 AND estado = 'confirmada'
      AND fin > $2::timestamptz AND inicio <= $2::timestamptz + interval '30 minutes'
    ORDER BY inicio, id
  `, [barbero, ahora, zonaHoraria]);
  const revision = resultado.rows.length
    ? createHash('sha256').update(JSON.stringify([barbero, resultado.rows.map(({ id, inicio, fin }) =>
      [id, inicio, fin])])).digest('hex')
    : null;
  return { revision, reservas: resultado.rows.map(({ fecha, hora_inicio, hora_fin }) => ({ fecha, hora_inicio, hora_fin })) };
}

export const opcionesAtencionSinReserva: RequestHandler = async (req, res) => {
  const ficha = await pool.query<{ id: string }>(
    'SELECT id FROM barberos WHERE usuario_id = $1 AND activo', [req.usuario!.id],
  );
  const barbero = ficha.rows[0]?.id;
  if (!barbero) throw new AppError('Tu ficha de barbero ya no está habilitada.', 403);
  const [servicios, reloj] = await Promise.all([serviciosActivosBarbero(pool, barbero), relojAtencion(pool)]);
  res.json({
    servicios, hoy: reloj.hoy, fecha_minima: reloj.fecha_minima,
    aviso: await avisoReservas(pool, barbero, reloj.ahora),
  });
};

export const registrarAtencionSinReserva: RequestHandler = async (req, res) => {
  const datos = datosAtencionSinReserva.parse(req.body);
  const usuario = req.usuario!.id;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cuenta = await client.query(
      "SELECT id FROM usuarios WHERE id = $1 AND activo AND rol = 'barbero' FOR SHARE", [usuario],
    );
    if (!cuenta.rowCount) throw new AppError('La cuenta ya no está habilitada.', 403);
    // Un mismo envío espera su resultado antes de volver a validar datos o crear un cliente.
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [`atencion-sin-reserva:${usuario}:${datos.solicitud}`]);
    const previa = await client.query<{ id: string }>(`
      SELECT id FROM atenciones WHERE registrado_por = $1 AND solicitud_id = $2
    `, [usuario, datos.solicitud]);
    if (previa.rows[0]) {
      await client.query('COMMIT');
      res.json({ id: previa.rows[0].id, mensaje: mensajeGuardado });
      return;
    }

    let cliente: string | undefined;
    if (datos.cliente.tipo === 'registrado') {
      const cuentaCliente = await client.query(
        "SELECT id FROM usuarios WHERE id = $1 AND activo AND rol = 'cliente' FOR SHARE", [datos.cliente.id],
      );
      if (cuentaCliente.rowCount) {
        const ficha = await client.query<{ id: string }>(
          'SELECT id FROM clientes WHERE usuario_id = $1 FOR UPDATE', [datos.cliente.id],
        );
        cliente = ficha.rows[0]?.id;
      }
      if (!cliente) throw new AppError('El cliente ya no tiene una cuenta activa. Elegí otro cliente.', 409);
    }
    // Respetar el orden de los escritores de reservas: cliente → barbero → servicio.
    const ficha = await client.query<{ id: string }>(
      'SELECT id FROM barberos WHERE usuario_id = $1 AND activo FOR UPDATE', [usuario],
    );
    const barbero = ficha.rows[0]?.id;
    if (!barbero) throw new AppError('Tu ficha de barbero ya no está habilitada.', 403);
    const catalogo = await client.query<{ precio_referencia: string }>(`
      SELECT s.precio_referencia FROM servicios s
      JOIN barbero_servicios bs ON bs.servicio_id = s.id
      WHERE s.id = $1 AND bs.barbero_id = $2 AND s.activo FOR SHARE OF s
    `, [datos.servicio, barbero]);
    const servicio = catalogo.rows[0];
    if (!servicio) throw new AppError('El servicio ya no está habilitado para este barbero. Elegí otro.', 409);

    const reloj = await relojAtencion(client, datos.momento);
    if (!reloj.valida) {
      throw new AppError('Elegí una fecha de hoy o de los seis días anteriores, con una hora que ya haya pasado (Buenos Aires).', 400);
    }
    if (datos.momento.tipo === 'ahora') {
      const aviso = await avisoReservas(client, barbero, reloj.ahora);
      if (aviso.revision !== (datos.revision_aviso ?? null)) {
        await client.query('ROLLBACK');
        const message = aviso.revision ? 'Revisá las reservas antes de confirmar la atención.'
          : 'Ya no hay reservas en curso ni próximas. Revisá y confirmá nuevamente.';
        res.status(409).json({ aviso, error: { message } });
        return;
      }
    }
    if (datos.cliente.tipo === 'ocasional') {
      const nueva = await client.query<{ id: string }>(`
        INSERT INTO clientes (nombre, telefono) VALUES ($1, $2) RETURNING id
      `, [datos.cliente.nombre, datos.cliente.telefono]);
      cliente = nueva.rows[0]!.id;
    }
    const atencion = await guardarAtencionYCobro(client, {
      reserva: null, cliente: cliente!, barbero, servicio: datos.servicio, referencia: servicio.precio_referencia,
      observacion: null, usuario, importe: datos.importe, medio_pago: datos.medio_pago,
      solicitud: datos.solicitud, fechaAtencion: reloj.fecha, fechaCarga: reloj.ahora,
    });
    await client.query('COMMIT');
    res.status(201).json({ id: atencion, mensaje: mensajeGuardado });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
