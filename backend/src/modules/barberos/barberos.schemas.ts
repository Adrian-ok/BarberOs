import { z } from 'zod';

export const idBarberoSchema = z.uuid('El identificador de barbero no es válido.');
export const filtrosBarberosSchema = z.object({
  busqueda: z.string().trim().max(254).default(''),
  estado: z.enum(['', 'activo', 'inactivo']).default(''),
  pagina: z.string().regex(/^[1-9]\d*$/, 'La página debe ser un entero positivo.')
    .default('1').transform(Number).pipe(z.number().int().max(2147483647)),
});
export const serviciosBarberoSchema = z.strictObject({
  servicios: z.array(z.uuid('Seleccioná servicios válidos.').transform((id) => id.toLowerCase()))
    .refine((ids) => new Set(ids).size === ids.length, 'No repitas un servicio.'),
});

const horaSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Ingresá una hora válida con formato HH:mm.');
export const jornadaBarberoSchema = z.strictObject({
  dia_semana: z.number().int().min(1).max(6),
  bloques: z.array(z.strictObject({ hora_inicio: horaSchema, hora_fin: horaSchema })),
}).superRefine(({ bloques }, ctx) => {
  const ordenados = bloques.map((bloque, indice) => ({ ...bloque, indice }))
    .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
  for (let i = 0; i < ordenados.length; i++) {
    const bloque = ordenados[i]!;
    if (bloque.hora_inicio < '08:00' || bloque.hora_inicio >= '20:00') {
      ctx.addIssue({ code: 'custom', path: ['bloques', bloque.indice, 'hora_inicio'], message: 'El inicio debe estar entre 08:00 y 19:59.' });
    }
    if (bloque.hora_fin > '20:00' || bloque.hora_fin <= bloque.hora_inicio) {
      ctx.addIssue({ code: 'custom', path: ['bloques', bloque.indice, 'hora_fin'], message: 'El fin debe ser posterior al inicio y no superar las 20:00.' });
    }
    if (i > 0 && bloque.hora_inicio < ordenados[i - 1]!.hora_fin) {
      ctx.addIssue({ code: 'custom', path: ['bloques', bloque.indice, 'hora_inicio'], message: 'Este tramo se superpone con otro del mismo día.' });
    }
  }
});
export type FiltrosBarberos = z.infer<typeof filtrosBarberosSchema>;
export type JornadaBarbero = z.infer<typeof jornadaBarberoSchema>;
