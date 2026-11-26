import type { RequestHandler } from 'express';
import escribirExcel, { type SheetData } from 'write-excel-file/node';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import { zonaHoraria } from '../reservas/reservas.service.js';

const fecha = z.union([
  z.literal(''),
  z.iso.date('Elegí una fecha válida.').refine((valor) => valor >= '0001-01-01', 'Elegí una fecha válida.'),
], 'Elegí una fecha válida.').default('');

const filtrosHistorial = z.strictObject({
  desde: fecha,
  hasta: fecha,
  cliente: z.string().trim().max(120, 'La búsqueda no puede superar los 120 caracteres.').default(''),
  origen: z.enum(['', 'con_reserva', 'ocasional'], 'Elegí un origen válido.').default(''),
}).refine(({ desde, hasta }) => !desde || !hasta || desde <= hasta, {
  path: ['hasta'], message: 'La fecha Hasta debe ser igual o posterior a la fecha Desde.',
});

const filtrosListado = filtrosHistorial.safeExtend({
  pagina: z.string().regex(/^[1-9]\d*$/, 'La página debe ser un entero positivo.')
    .default('1').transform(Number).pipe(z.number().int().max(2147483647)),
});

interface AtencionHistorial {
  id: string;
  fecha: string;
  cliente: string;
  servicio: string;
  origen: 'con_reserva' | 'ocasional';
  importe: string | null;
  medio_pago: 'efectivo' | 'transferencia' | 'tarjeta' | null;
}

interface DetalleAtencion extends AtencionHistorial {
  reserva_inicio: string | null;
  reserva_fin: string | null;
}

const formatoFecha = `'YYYY-MM-DD"T"HH24:MI:SS.MS'`;
const camposAtencion = `a.id, to_char(a.fecha_atencion AT TIME ZONE $2, ${formatoFecha}) AS fecha,
  c.nombre AS cliente, s.nombre AS servicio,
  CASE WHEN a.reserva_id IS NULL THEN 'ocasional' ELSE 'con_reserva' END AS origen,
  p.importe, p.medio_pago`;

const desdeAtenciones = `FROM atenciones a
  JOIN barberos b ON b.id = a.barbero_id
  JOIN clientes c ON c.id = a.cliente_id
  JOIN servicios s ON s.id = a.servicio_realizado_id
  LEFT JOIN cobros p ON p.atencion_id = a.id`;

const propias = 'b.usuario_id = $1 AND b.activo';
const atencionesFiltradas = `${desdeAtenciones}
  WHERE ${propias}
    AND ($3::date IS NULL OR a.fecha_atencion >= ($3::date::timestamp AT TIME ZONE $2))
    AND ($4::date IS NULL OR a.fecha_atencion < (($4::date + 1)::timestamp AT TIME ZONE $2))
    AND ($5::text IS NULL OR c.nombre ILIKE $5)
    AND ($6::text IS NULL OR (a.reserva_id IS NOT NULL) = ($6 = 'con_reserva'))`;

const seleccionarHistorial = `SELECT ${camposAtencion} ${atencionesFiltradas}
  ORDER BY a.fecha_atencion DESC, a.id DESC`;

function parametrosHistorial(usuario: string, filtros: z.infer<typeof filtrosHistorial>) {
  const cliente = filtros.cliente ? `%${filtros.cliente.replace(/[\\%_]/g, '\\$&')}%` : null;
  return [usuario, zonaHoraria, filtros.desde || null, filtros.hasta || null, cliente, filtros.origen || null];
}

export const listarHistorialAtenciones: RequestHandler = async (req, res) => {
  const filtros = filtrosListado.parse(req.query);
  const valores = parametrosHistorial(req.usuario!.id, filtros);
  const porPagina = 10;
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const conteo = await client.query<{ total: number }>(`SELECT count(*)::int AS total ${atencionesFiltradas}`, valores);
    const total = conteo.rows[0]!.total;
    const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
    const pagina = Math.min(totalPaginas, filtros.pagina);
    const listado = await client.query<AtencionHistorial>(`${seleccionarHistorial} LIMIT $7 OFFSET $8`,
      [...valores, porPagina, (pagina - 1) * porPagina]);
    await client.query('COMMIT');
    res.json({ atenciones: listado.rows, paginacion: { pagina, porPagina, total, totalPaginas } });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const detalleHistorialAtencion: RequestHandler = async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  const noDisponible = () => new AppError('La atención no está disponible.', 404);
  if (!id.success) throw noDisponible();
  const resultado = await pool.query<DetalleAtencion>(`
    SELECT ${camposAtencion},
      to_char(r.inicio AT TIME ZONE $2, ${formatoFecha}) AS reserva_inicio,
      to_char(r.fin AT TIME ZONE $2, ${formatoFecha}) AS reserva_fin
    ${desdeAtenciones}
    LEFT JOIN reservas r ON r.id = a.reserva_id AND r.barbero_id = a.barbero_id
    WHERE ${propias} AND a.id = $3
  `, [req.usuario!.id, zonaHoraria, id.data]);
  if (!resultado.rows[0]) throw noDisponible();
  res.json({ atencion: resultado.rows[0] });
};

const mediosPago = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta' };
const encabezados = ['Fecha y hora', 'Cliente', 'Servicio realizado', 'Origen', 'Importe cobrado (ARS)', 'Medio de pago'];

export const exportarHistorialAtenciones: RequestHandler = async (req, res) => {
  const filtros = filtrosHistorial.parse(req.query);
  const resultado = await pool.query<AtencionHistorial>(seleccionarHistorial, parametrosHistorial(req.usuario!.id, filtros));
  if (res.destroyed) return;
  const filas: SheetData = [encabezados.map((value) => ({ value, fontWeight: 'bold' }))];
  for (const atencion of resultado.rows) {
    filas.push([
      // Excel no almacena la zona horaria: se escribe la hora local ya calculada por PostgreSQL.
      { type: Date, value: new Date(`${atencion.fecha}Z`), format: 'dd/mm/yyyy hh:mm' },
      { type: String, value: atencion.cliente },
      { type: String, value: atencion.servicio },
      atencion.origen === 'con_reserva' ? 'Con reserva' : 'Ocasional',
      atencion.importe === null ? null : { type: Number, value: Number(atencion.importe), format: '#,##0.00' },
      atencion.medio_pago === null ? null : mediosPago[atencion.medio_pago],
    ]);
  }
  const archivo = await escribirExcel(filas, {
    sheet: 'Atenciones', columns: [22, 32, 28, 17, 24, 18].map((width) => ({ width })),
  }).toBuffer();
  if (res.destroyed) return;
  res.attachment('historial-atenciones.xlsx').send(archivo);
};
