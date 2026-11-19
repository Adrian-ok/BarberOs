import { z } from 'zod';
import { emailSchema, nombreSchema, passwordSchema, telefonoSchema } from '../auth/auth.schemas.js';

export const idUsuarioSchema = z.uuid('El identificador de usuario no es válido.');
export const filtrosUsuariosSchema = z.object({
  busqueda: z.string().trim().max(254).default(''),
  rol: z.enum(['', 'cliente', 'barbero', 'administrador']).default(''),
  estado: z.enum(['', 'habilitado', 'deshabilitado']).default(''),
  pagina: z.string().regex(/^[1-9]\d*$/, 'La página debe ser un entero positivo.')
    .default('1').transform(Number).pipe(z.number().int().max(2147483647)),
});
export type FiltrosUsuarios = z.infer<typeof filtrosUsuariosSchema>;
export const crearUsuarioSchema = z.discriminatedUnion('rol', [
  z.strictObject({ rol: z.literal('cliente'), email: emailSchema, password: passwordSchema, nombre: nombreSchema, telefono: telefonoSchema }),
  z.strictObject({ rol: z.literal('barbero'), email: emailSchema, password: passwordSchema, nombre: nombreSchema }),
  z.strictObject({ rol: z.literal('administrador'), email: emailSchema, password: passwordSchema }),
]);
export const editarUsuarioSchemas = {
  cliente: z.strictObject({ email: emailSchema, nombre: nombreSchema, telefono: telefonoSchema }),
  barbero: z.strictObject({ email: emailSchema, nombre: nombreSchema }),
  administrador: z.strictObject({ email: emailSchema }),
};
export const estadoUsuarioSchema = z.strictObject({ activo: z.boolean() });
export const claveUsuarioSchema = z.strictObject({ password: passwordSchema });
export type NuevoUsuario = z.infer<typeof crearUsuarioSchema>;
