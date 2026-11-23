import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import type { CrearReserva } from './reservas.schemas.js';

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

async function jornadasBarbero(client: PoolClient, barbero: string): Promise<Jornada[]> {
  const resultado = await client.query<Jornada>(`
    SELECT dia_semana, to_char(hora_inicio, 'HH24:MI') AS hora_inicio,
      to_char(hora_fin, 'HH24:MI') AS hora_fin
    FROM horarios_laborales WHERE barbero_id = $1 ORDER BY dia_semana, hora_inicio
  `, [barbero]);
  return resultado.rows;
}

async function ocupacionesReserva(client: PoolClient, barbero: string, usuario: string, ahora: Date) {
  const resultado = await client.query<Ocupacion>(`
    SELECT r.inicio, r.fin FROM reservas r
    WHERE r.estado <> 'cancelada'
      AND (r.barbero_id = $1 OR r.cliente_id = (SELECT id FROM clientes WHERE usuario_id = $2))
      AND r.fin > $3::timestamptz AND r.inicio < $3::timestamptz + interval '8 days'
  `, [barbero, usuario, ahora]);
  return resultado.rows;
}

export async function opcionesReserva(seleccion: { servicio?: string; barbero?: string }, usuario: string) {
  const ahora = new Date();
  const client = await pool.connect();
  try {
    // Catálogo, habilitaciones y jornadas deben pertenecer a la misma instantánea.
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const servicios = await client.query<ServicioReserva>(`
      SELECT id, nombre, precio_referencia, duracion_minutos
      FROM servicios WHERE activo ORDER BY lower(nombre), id
    `);
    const servicio = servicios.rows.find((fila) => fila.id === seleccion.servicio);
    if (seleccion.servicio && !servicio) throw new AppError('El servicio ya no está disponible. Elegí otro.', 409);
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
        throw new AppError('El barbero ya no está habilitado para este servicio. Elegí otro.', 409);
      }
      if (seleccion.barbero) {
        jornadas = await jornadasBarbero(client, seleccion.barbero);
        ocupaciones = await ocupacionesReserva(client, seleccion.barbero, usuario, ahora);
      }
    }
    await client.query('COMMIT');
    return {
      servicios: servicios.rows, barberos, zonaHoraria, hoy: fechaHoy(ahora),
      dias: seleccion.barbero && servicio ? calcularDias(jornadas, servicio.duracion_minutos, ahora, ocupaciones) : [],
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function crearReserva(datos: CrearReserva, usuario: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Cuentas antes de perfiles, igual que en Usuarios; luego cliente → barbero → servicio.
    const cuenta = await client.query(
      "SELECT id FROM usuarios WHERE id = $1 AND activo AND rol = 'cliente' FOR SHARE", [usuario],
    );
    if (!cuenta.rowCount) throw new AppError('La cuenta ya no está habilitada para reservar.', 403);
    const cliente = await client.query<{ id: string }>(
      'SELECT id FROM clientes WHERE usuario_id = $1 FOR UPDATE', [usuario],
    );
    if (!cliente.rows[0]) throw new AppError('No se encontró tu ficha de cliente.', 403);
    const cuentaBarbero = await client.query(`
      SELECT u.id FROM usuarios u JOIN barberos b ON b.usuario_id = u.id
      WHERE b.id = $1 AND u.activo AND u.rol = 'barbero' FOR SHARE OF u
    `, [datos.barbero]);
    if (!cuentaBarbero.rowCount) throw new AppError('El barbero ya no está disponible. Elegí otro.', 409);
    const barbero = await client.query(
      'SELECT id FROM barberos WHERE id = $1 AND activo FOR UPDATE', [datos.barbero],
    );
    if (!barbero.rowCount) throw new AppError('El barbero ya no está disponible. Elegí otro.', 409);
    const catalogo = await client.query<ServicioReserva>(`
      SELECT id, nombre, precio_referencia, duracion_minutos FROM servicios
      WHERE id = $1 AND activo FOR SHARE
    `, [datos.servicio]);
    const servicio = catalogo.rows[0];
    if (!servicio) throw new AppError('El servicio ya no está disponible. Elegí otro.', 409);
    const habilitado = await client.query(
      'SELECT 1 FROM barbero_servicios WHERE barbero_id = $1 AND servicio_id = $2',
      [datos.barbero, datos.servicio],
    );
    if (!habilitado.rowCount) throw new AppError('El barbero ya no está habilitado para este servicio. Elegí otro.', 409);
    if (servicio.precio_referencia !== datos.precio_referencia || servicio.duracion_minutos !== datos.duracion_minutos) {
      throw new AppError('El precio o la duración cambiaron. Revisá los valores actualizados antes de confirmar.', 409);
    }
    // READ COMMITTED: después de esperar los bloqueos se ven las reservas recién confirmadas.
    const jornadas = await jornadasBarbero(client, datos.barbero);
    const ahora = new Date();
    const ocupaciones = await ocupacionesReserva(client, datos.barbero, usuario, ahora);
    const dias = calcularDias(jornadas, servicio.duracion_minutos, new Date(), ocupaciones);
    const hora = dias.find((d) => d.fecha === datos.fecha)?.horas.find((h) => h.inicio === datos.hora);
    if (!hora) {
      throw new AppError('Ese horario ya no está disponible para vos o para el barbero. Elegí otro horario.', 409);
    }
    const resultado = await client.query<{ id: string }>(`
      INSERT INTO reservas (cliente_id, barbero_id, servicio_reservado_id, inicio, fin, precio_referencia, creado_por)
      VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id
    `, [cliente.rows[0].id, datos.barbero, servicio.id,
      `${datos.fecha}T${hora.inicio}:00-03:00`, `${datos.fecha}T${hora.fin}:00-03:00`,
      servicio.precio_referencia, usuario]);
    await client.query('COMMIT');
    return { id: resultado.rows[0]!.id };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

const camposReserva = `
  r.id, r.estado, s.nombre AS servicio, b.nombre AS barbero, c.nombre AS cliente,
  to_char(r.inicio AT TIME ZONE '${zonaHoraria}', 'YYYY-MM-DD') AS fecha,
  to_char(r.inicio AT TIME ZONE '${zonaHoraria}', 'HH24:MI') AS hora_inicio,
  to_char(r.fin AT TIME ZONE '${zonaHoraria}', 'HH24:MI') AS hora_fin,
  (extract(epoch FROM (r.fin - r.inicio)) / 60)::int AS duracion_minutos,
  r.precio_referencia`;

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
  const resultado = await pool.query(`
    SELECT ${camposReserva} ${desdeReservas} AND r.id = $2
  `, [usuario, id]);
  if (!resultado.rows[0]) throw new AppError('No se encontró la reserva.', 404);
  return { reserva: resultado.rows[0] };
}
