import { z } from 'zod';

export const idServicioSchema = z.uuid('El identificador de servicio no es válido.');
export const filtrosServiciosSchema = z.object({
  busqueda: z.string().trim().max(120).default(''),
  estado: z.enum(['', 'activo', 'inactivo']).default(''),
  pagina: z.string().regex(/^[1-9]\d*$/, 'La página debe ser un entero positivo.')
    .default('1').transform(Number).pipe(z.number().int().max(2147483647)),
});

const precioSchema = z.union([z.string(), z.number().finite()])
  .transform((valor) => String(valor).trim().replace(',', '.'))
  .pipe(z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Ingresá un precio desde cero, con hasta 10 enteros y 2 decimales.'));

const duracionSchema = z.union([z.string(), z.number().finite()])
  .transform((valor) => String(valor).trim())
  .pipe(z.string().regex(/^[1-9]\d*$/, 'Ingresá una duración en minutos enteros mayor que cero.'))
  .transform(Number)
  .pipe(z.number().int().max(2147483647, 'La duración es demasiado grande.'));

export const datosServicioSchema = z.strictObject({
  nombre: z.string().trim().min(2, 'Ingresá un nombre de al menos 2 caracteres.').max(120),
  precio_referencia: precioSchema,
  duracion_minutos: duracionSchema,
});
export const estadoServicioSchema = z.strictObject({ activo: z.boolean() });
export type DatosServicio = z.infer<typeof datosServicioSchema>;
export type FiltrosServicios = z.infer<typeof filtrosServiciosSchema>;
