import { z } from 'zod';

export const opcionesReservaSchema = z.strictObject({
  servicio: z.uuid('Seleccioná un servicio válido.').transform((id) => id.toLowerCase()).optional(),
  barbero: z.uuid('Seleccioná un barbero válido.').transform((id) => id.toLowerCase()).optional(),
}).refine((datos) => !datos.barbero || datos.servicio, {
  message: 'Elegí un servicio antes de elegir barbero.',
});

export const idReservaSchema = z.uuid('El identificador de reserva no es válido.');
export const crearReservaSchema = z.strictObject({
  servicio: z.uuid().transform((id) => id.toLowerCase()),
  barbero: z.uuid().transform((id) => id.toLowerCase()),
  fecha: z.iso.date('Elegí una fecha válida.'),
  hora: z.string().regex(/^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/, 'Elegí un horario válido.'),
  precio_referencia: z.string().regex(/^\d{1,10}\.\d{2}$/, 'Revisá el precio del servicio.'),
  duracion_minutos: z.number().int().positive().max(2147483647),
});
export type CrearReserva = z.infer<typeof crearReservaSchema>;

export const filtrosReservasSchema = z.object({
  pagina: z.string().regex(/^[1-9]\d*$/, 'La página debe ser un entero positivo.')
    .default('1').transform(Number).pipe(z.number().int().max(2147483647)),
});
export type FiltrosReservas = z.infer<typeof filtrosReservasSchema>;
