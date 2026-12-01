import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import type { Usuario } from '../auth/auth.service.js';
import type { CancelarReserva, CrearReserva, ReprogramarReserva } from './reservas.schemas.js';

interface ServicioReserva {
  id: string;
  nombre: string;
  precio_referencia: string;
  duracion_minutos: number;
}
interface BarberoReserva { id: string; nombre: string }
interface Jornada { dia_semana: number; hora_inicio: string; hora_fin: string }
interface DiaReserva {
  fecha: string;
  horas: { inicio: string; fin: string }[];
}
interface Ocupacion { inicio: Date; fin: Date }
interface ReservaActual {
  id: string;
  estado: string;
  inicio: Date;
  fin: Date;
  servicio_reservado_id: string;
  barbero_id: string;
  precio_referencia: string;
  duracion_minutos: number;
}

function validarCambioReserva(reserva: ReservaActual, accion: 'reprogramar' | 'cancelar', ahora = new Date()) {
  if (reserva.estado !== 'confirmada' || reserva.inicio.getTime() - ahora.getTime() < 2 * 60 * 60_000) {
    throw new AppError(`Solo podés ${accion} una reserva confirmada con al menos dos horas de anticipación a su inicio.`, 409);
  }
}

function revisionReserva(reserva: ReservaActual) {
  return JSON.stringify([reserva.estado, reserva.inicio.toISOString(), reserva.fin.toISOString(),
    reserva.servicio_reservado_id, reserva.barbero_id, reserva.precio_referencia]);
}

async function reservaActual(client: PoolClient, id: string, usuario: string, bloquear = false, accion: 'reprogramar' | 'cancelar' = 'reprogramar') {
  const resultado = await client.query<ReservaActual>(`
    SELECT ${camposReserva}, r.inicio, r.fin, r.servicio_reservado_id, r.barbero_id
    ${desdeReservas} AND r.id = $2 ${bloquear ? 'FOR UPDATE OF r' : ''}
  `, [usuario, id]);
  const reserva = resultado.rows[0];
  if (!reserva) throw new AppError('No se encontró la reserva.', 404);
  validarCambioReserva(reserva, accion);
  return reserva;
}

export const zonaHoraria = 'America/Argentina/Buenos_Aires';
const fechaLocal = new Intl.DateTimeFormat('en-CA', {
  timeZone: zonaHoraria, year: 'numeric', month: '2-digit', day: '2-digit',
});
const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
const horaTexto = (valor: number) => `${String(Math.floor(valor / 60)).padStart(2, '0')}:${String(valor % 60).padStart(2, '0')}`;

export function fechaHoy(ahora = new Date()): string {
  const partes = fechaLocal.formatToParts(ahora);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)!.value;
  return `${parte('year')}-${parte('month')}-${parte('day')}`;
}

export function calcularDias(jornadas: Jornada[], duracion: number, ahora = new Date(), ocupaciones: Ocupacion[] = []): DiaReserva[] {
  const hoy = fechaHoy(ahora);
  const dias: DiaReserva[] = [];
  for (let indice = 0; indice < 7; indice++) {
    const dia = new Date(`${hoy}T12:00:00-03:00`);
    dia.setUTCDate(dia.getUTCDate() + indice);
    const fecha = dia.toISOString().slice(0, 10);
    const semana = dia.getUTCDay();
    if (semana === 0) continue;
    const horas = new Map<string, { inicio: string; fin: string }>();
    for (const jornada of jornadas) {
      if (jornada.dia_semana !== semana) continue;
      const inicio = Math.max(8 * 60, minutos(jornada.hora_inicio));
      const fin = Math.min(20 * 60, minutos(jornada.hora_fin));
      for (let minuto = Math.ceil(inicio / 15) * 15; minuto + duracion <= fin; minuto += 15) {
        const hora = horaTexto(minuto);
        const inicioTurno = new Date(`${fecha}T${hora}:00-03:00`).getTime();
        const finTurno = inicioTurno + duracion * 60_000;
        if (inicioTurno <= ahora.getTime()) continue;
        if (ocupaciones.some((o) => inicioTurno < o.fin.getTime() && finTurno > o.inicio.getTime())) continue;
        horas.set(hora, { inicio: hora, fin: horaTexto(minuto + duracion) });
      }
    }
    const opciones = [...horas.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));
    // Hoy se oculta si ya no quedan horarios; el resto de los días hábiles se conserva.
    if (fecha === hoy && !opciones.length) continue;
    dias.push({ fecha, horas: opciones });
  }
  return dias;
}

export async function jornadasBarbero(client: PoolClient, barbero: string): Promise<Jornada[]> {
  const resultado = await client.query<Jornada>(`
    SELECT dia_semana, to_char(hora_inicio, 'HH24:MI') AS hora_inicio,
      to_char(hora_fin, 'HH24:MI') AS hora_fin
    FROM horarios_laborales WHERE barbero_id = $1 ORDER BY dia_semana, hora_inicio
  `, [barbero]);
  return resultado.rows;
}

export async function ocupacionesReserva(client: PoolClient, barbero: string, usuario: string, ahora: Date, excluir?: string) {
  const resultado = await client.query<Ocupacion>(`
    SELECT r.inicio, r.fin FROM reservas r
    WHERE r.estado <> 'cancelada'
      AND (r.barbero_id = $1 OR r.cliente_id = (SELECT id FROM clientes WHERE usuario_id = $2))
      AND r.fin > $3::timestamptz AND r.inicio < $3::timestamptz + interval '8 days'
      AND ($4::uuid IS NULL OR r.id <> $4)
    UNION ALL
    SELECT inicio, fin FROM bloqueos_agenda
    WHERE barbero_id = $1 AND levantado_en IS NULL
      AND fin > $3::timestamptz AND inicio < $3::timestamptz + interval '8 days'
  `, [barbero, usuario, ahora, excluir ?? null]);
  return resultado.rows;
}

export async function opcionesReserva(seleccion: { servicio?: string; barbero?: string }, usuario: string, id?: string) {
  const ahora = new Date();
  const client = await pool.connect();
  try {
    // Catálogo, habilitaciones y jornadas deben pertenecer a la misma instantánea.
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const reserva = id ? await reservaActual(client, id, usuario) : null;
    seleccion = {
      servicio: seleccion.servicio ?? reserva?.servicio_reservado_id,
      barbero: seleccion.barbero ?? reserva?.barbero_id,
    };
    const servicios = await client.query<ServicioReserva>(`
      SELECT id, nombre, precio_referencia, duracion_minutos
      FROM servicios WHERE activo ORDER BY lower(nombre), id
    `);
    const servicio = servicios.rows.find((fila) => fila.id === seleccion.servicio);
    if (seleccion.servicio && !servicio && !reserva) throw new AppError('El servicio ya no está disponible. Elegí otro.', 409);
    // Reprogramar el mismo servicio conserva las condiciones de la reserva.
    if (reserva && servicio?.id === reserva.servicio_reservado_id) {
      servicio.precio_referencia = reserva.precio_referencia;
      servicio.duracion_minutos = reserva.duracion_minutos;
    }
    let barberos: BarberoReserva[] = [];
    let jornadas: Jornada[] = [];
    let ocupaciones: Ocupacion[] = [];
    if (servicio) {
      const resultado = await client.query<BarberoReserva>(`
        SELECT b.id, b.nombre FROM barberos b
        JOIN usuarios u ON u.id = b.usuario_id
        JOIN barbero_servicios bs ON bs.barbero_id = b.id
        WHERE b.activo AND u.activo AND u.rol = 'barbero' AND bs.servicio_id = $1
        ORDER BY lower(b.nombre), b.id
      `, [servicio.id]);
      barberos = resultado.rows;
      if (seleccion.barbero && !barberos.some((b) => b.id === seleccion.barbero)) {
        if (!reserva) throw new AppError('El barbero ya no está habilitado para este servicio. Elegí otro.', 409);
        seleccion.barbero = undefined;
      }
      if (seleccion.barbero) {
        jornadas = await jornadasBarbero(client, seleccion.barbero);
        ocupaciones = await ocupacionesReserva(client, seleccion.barbero, usuario, ahora, id);
      }
    }
    await client.query('COMMIT');
    return {
      servicios: servicios.rows, barberos, zonaHoraria, hoy: fechaHoy(ahora),
      dias: seleccion.barbero && servicio ? calcularDias(jornadas, servicio.duracion_minutos, ahora, ocupaciones) : [],
      ...(reserva ? {
        reserva: { ...reserva, revision: revisionReserva(reserva) },
        seleccion: { servicio: servicio?.id ?? '', barbero: servicio ? seleccion.barbero ?? '' : '' },
      } : {}),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export function crearReserva(datos: CrearReserva, usuario: string) {
  return guardarReserva(datos, usuario);
}

export async function buscarClientesReserva(busqueda: string) {
  const resultado = await pool.query(`
    SELECT u.id, c.nombre, u.email FROM clientes c JOIN usuarios u ON u.id = c.usuario_id
    WHERE u.activo AND u.rol = 'cliente' AND (c.nombre ILIKE $1 OR u.email ILIKE $1)
    ORDER BY lower(c.nombre), c.id LIMIT 11
  `, [`%${busqueda.replace(/[\\%_]/g, '\\$&')}%`]);
  return { clientes: resultado.rows.slice(0, 10), hayMas: resultado.rows.length > 10 };
}

export async function serviciosActivosBarbero(client: Pick<PoolClient, 'query'>, barbero: string) {
  const resultado = await client.query<ServicioReserva>(`
    SELECT s.id, s.nombre, s.precio_referencia, s.duracion_minutos FROM servicios s
    JOIN barbero_servicios bs ON bs.servicio_id = s.id
    WHERE bs.barbero_id = $1 AND s.activo ORDER BY lower(s.nombre), s.id
  `, [barbero]);
  return resultado.rows;
}

export async function opcionesPorBarbero(barberoId: string, cliente: string, servicio?: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const ficha = await client.query(`
      SELECT u.id, c.nombre, u.email FROM clientes c JOIN usuarios u ON u.id = c.usuario_id
      WHERE u.id = $1 AND u.activo AND u.rol = 'cliente'
    `, [cliente]);
    if (!ficha.rowCount) throw new AppError('El cliente ya no tiene una cuenta activa. Elegí otro cliente.', 409);
    const servicios = await serviciosActivosBarbero(client, barberoId);
    const elegido = servicios.find(s => s.id === servicio);
    const ahora = new Date();
    const dias = elegido ? calcularDias(await jornadasBarbero(client, barberoId), elegido.duracion_minutos,
      ahora, await ocupacionesReserva(client, barberoId, cliente, ahora)) : [];
    await client.query('COMMIT');
    return { cliente: ficha.rows[0], servicios, dias };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

type ActorAgenda = Pick<Usuario, 'id' | 'rol'>;

export function crearPorBarbero(datos: Omit<CrearReserva, 'barbero'> & { cliente: string }, barbero: string, actor: ActorAgenda) {
  return guardarReserva({ ...datos, barbero }, datos.cliente, undefined, actor);
}

export function reprogramarReserva(id: string, datos: ReprogramarReserva, usuario: string) {
  return guardarReserva(datos, usuario, id);
}

async function guardarReserva(datos: CrearReserva & { revision?: string },
  usuario: string, id?: string, actor?: ActorAgenda) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Cuentas antes de perfiles, igual que en Usuarios; luego cliente → barbero → servicio.
    if (actor) {
      const autorizado = await client.query(
        'SELECT id FROM usuarios WHERE id = $1 AND rol = $2 AND activo FOR SHARE', [actor.id, actor.rol]);
      if (!autorizado.rowCount) throw new AppError('La cuenta ya no está habilitada.', 403);
    }
    const cuenta = await client.query(
      "SELECT id FROM usuarios WHERE id = $1 AND activo AND rol = 'cliente' FOR SHARE", [usuario],
    );
    if (!cuenta.rowCount) throw new AppError('La cuenta del cliente no está habilitada para reservar.', actor ? 409 : 403);
    const cliente = await client.query<{ id: string }>(
      'SELECT id FROM clientes WHERE usuario_id = $1 FOR UPDATE', [usuario],
    );
    if (!cliente.rows[0]) throw new AppError('No se encontró tu ficha de cliente.', 403);
    // El bloqueo del cliente serializa altas y cambios de sus turnos antes de bloquear la reserva.
    const reserva = id ? await reservaActual(client, id, usuario, true) : null;
    if (reserva && (!('revision' in datos) || datos.revision !== revisionReserva(reserva))) {
      throw new AppError('La reserva cambió desde que la abriste. Revisá sus datos actuales antes de confirmar nuevamente.', 409);
    }
    const cuentaBarbero = await client.query(`
      SELECT b.id FROM usuarios u JOIN barberos b ON b.usuario_id = u.id
      WHERE b.id = $1 AND u.activo AND u.rol = 'barbero' FOR SHARE OF u
    `, [datos.barbero]);
    if (!cuentaBarbero.rowCount) throw new AppError('El barbero ya no está disponible. Elegí otro.', 409);
    const barberoId = cuentaBarbero.rows[0].id;
    const barbero = await client.query(
      'SELECT id FROM barberos WHERE id = $1 AND activo FOR UPDATE', [barberoId],
    );
    if (!barbero.rowCount) throw new AppError('El barbero ya no está disponible. Elegí otro.', 409);
    const catalogo = await client.query<ServicioReserva>(`
      SELECT id, nombre, precio_referencia, duracion_minutos FROM servicios
      WHERE id = $1 AND activo FOR SHARE
    `, [datos.servicio]);
    const servicio = catalogo.rows[0];
    if (!servicio) throw new AppError('El servicio ya no está disponible. Elegí otro.', 409);
    if (reserva && servicio.id === reserva.servicio_reservado_id) {
      servicio.precio_referencia = reserva.precio_referencia;
      servicio.duracion_minutos = reserva.duracion_minutos;
    }
    const habilitado = await client.query(
      'SELECT 1 FROM barbero_servicios WHERE barbero_id = $1 AND servicio_id = $2',
      [barberoId, datos.servicio],
    );
    if (!habilitado.rowCount) throw new AppError('El barbero ya no está habilitado para este servicio. Elegí otro.', 409);
    if (servicio.precio_referencia !== datos.precio_referencia || servicio.duracion_minutos !== datos.duracion_minutos) {
      throw new AppError('El precio o la duración cambiaron. Revisá los valores actualizados antes de confirmar.', 409);
    }
    // READ COMMITTED: después de esperar los bloqueos se ven las reservas recién confirmadas.
    const jornadas = await jornadasBarbero(client, barberoId);
    const ahora = new Date();
    const ocupaciones = await ocupacionesReserva(client, barberoId, usuario, ahora, id);
    const dias = calcularDias(jornadas, servicio.duracion_minutos, new Date(), ocupaciones);
    const hora = dias.find((d) => d.fecha === datos.fecha)?.horas.find((h) => h.inicio === datos.hora);
    if (!hora) {
      throw new AppError('Ese horario ya no está disponible. Elegí otro horario.', 409);
    }
    // Revalidar el plazo después de esperar los bloqueos y consultar disponibilidad.
    if (reserva) validarCambioReserva(reserva, 'reprogramar');
    const resultado = reserva ? await client.query<{ id: string }>(`
      UPDATE reservas SET barbero_id = $2, servicio_reservado_id = $3,
        inicio = $4, fin = $5, precio_referencia = $6
      WHERE id = $1 RETURNING id
    `, [id, barberoId, servicio.id, `${datos.fecha}T${hora.inicio}:00-03:00`,
      `${datos.fecha}T${hora.fin}:00-03:00`, servicio.precio_referencia])
      : await client.query<{ id: string }>(`
      INSERT INTO reservas (cliente_id, barbero_id, servicio_reservado_id, inicio, fin, precio_referencia, creado_por)
      VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id
    `, [cliente.rows[0].id, barberoId, servicio.id,
      `${datos.fecha}T${hora.inicio}:00-03:00`, `${datos.fecha}T${hora.fin}:00-03:00`,
       servicio.precio_referencia, actor?.id ?? usuario]);
    await client.query('COMMIT');
    return { id: resultado.rows[0]!.id };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function cancelarReserva(id: string, datos: CancelarReserva, usuario: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cuenta = await client.query(
      "SELECT id FROM usuarios WHERE id = $1 AND activo AND rol = 'cliente' FOR SHARE", [usuario],
    );
    if (!cuenta.rowCount) throw new AppError('La cuenta ya no está habilitada para cancelar reservas.', 403);
    const cliente = await client.query('SELECT id FROM clientes WHERE usuario_id = $1 FOR UPDATE', [usuario]);
    if (!cliente.rowCount) throw new AppError('No se encontró tu ficha de cliente.', 403);
    const reserva = await reservaActual(client, id, usuario, true, 'cancelar');
    if (datos.revision !== revisionReserva(reserva)) {
      throw new AppError('La reserva cambió desde que la abriste. Revisá sus datos actuales antes de confirmar la cancelación.', 409);
    }
    // Serializa la liberación del horario con las altas y reprogramaciones del barbero.
    // Se permite cancelar aunque su ficha o el servicio hayan sido desactivados.
    await client.query('SELECT id FROM barberos WHERE id = $1 FOR UPDATE', [reserva.barbero_id]);
    validarCambioReserva(reserva, 'cancelar');
    const resultado = await client.query<{ id: string }>(`
      UPDATE reservas SET estado = 'cancelada', motivo_cancelacion = $2, cancelado_por = $3
      WHERE id = $1 AND estado = 'confirmada' AND inicio >= clock_timestamp() + interval '2 hours'
      RETURNING id
    `, [id, datos.motivo_cancelacion, usuario]);
    if (!resultado.rowCount) throw new AppError('Ya no se cumple el plazo de dos horas para cancelar la reserva.', 409);
    await client.query('COMMIT');
    return { id: resultado.rows[0]!.id, mensaje: 'Tu reserva fue cancelada. El horario quedó disponible.' };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

const camposReserva = `
  r.id, r.estado, s.nombre AS servicio, b.nombre AS barbero, c.nombre AS cliente,
  (r.estado = 'confirmada' AND r.inicio >= clock_timestamp() + interval '2 hours') AS puede_reprogramar,
  (r.estado = 'confirmada' AND r.inicio >= clock_timestamp() + interval '2 hours') AS puede_cancelar,
  to_char(r.inicio AT TIME ZONE '${zonaHoraria}', 'YYYY-MM-DD') AS fecha,
  to_char(r.inicio AT TIME ZONE '${zonaHoraria}', 'HH24:MI') AS hora_inicio,
  to_char(r.fin AT TIME ZONE '${zonaHoraria}', 'HH24:MI') AS hora_fin,
  (extract(epoch FROM (r.fin - r.inicio)) / 60)::int AS duracion_minutos,
  r.precio_referencia, r.motivo_cancelacion`;

const desdeReservas = `
  FROM reservas r JOIN clientes c ON c.id = r.cliente_id
  JOIN barberos b ON b.id = r.barbero_id JOIN servicios s ON s.id = r.servicio_reservado_id
  WHERE c.usuario_id = $1`;

export async function listarReservas(usuario: string, pagina: number) {
  const porPagina = 10;
  const client = await pool.connect();
  try {
    // Total y filas deben pertenecer a la misma instantánea del historial.
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const conteo = await client.query<{ total: number }>(`SELECT COUNT(*)::int AS total ${desdeReservas}`, [usuario]);
    const total = conteo.rows[0]!.total;
    const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
    const paginaFinal = Math.min(pagina, totalPaginas);
    const resultado = await client.query(`
      SELECT ${camposReserva} ${desdeReservas}
      ORDER BY (r.estado = 'confirmada' AND r.fin > now()) DESC,
        CASE WHEN r.estado = 'confirmada' AND r.fin > now() THEN r.inicio END ASC,
        r.inicio DESC, r.id
      LIMIT $2 OFFSET $3
    `, [usuario, porPagina, (paginaFinal - 1) * porPagina]);
    await client.query('COMMIT');
    return {
      reservas: resultado.rows,
      paginacion: { pagina: paginaFinal, porPagina, total, totalPaginas },
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function detalleReserva(id: string, usuario: string) {
  const resultado = await pool.query<ReservaActual>(`
    SELECT ${camposReserva}, r.inicio, r.fin, r.servicio_reservado_id, r.barbero_id
    ${desdeReservas} AND r.id = $2
  `, [usuario, id]);
  const fila = resultado.rows[0];
  if (!fila) throw new AppError('No se encontró la reserva.', 404);
  const { inicio, fin, servicio_reservado_id, barbero_id, ...reserva } = fila;
  return { reserva: { ...reserva, revision: revisionReserva(fila) } };
}
