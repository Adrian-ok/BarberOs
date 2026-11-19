import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email('Ingresá un email válido.').max(254);
export const passwordSchema = z.string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .regex(/\p{Lu}/u, 'La contraseña debe incluir una mayúscula.')
  .regex(/[^\p{L}\p{N}\s]/u, 'La contraseña debe incluir un símbolo.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'La contraseña no puede superar los 72 bytes.');
export const nombreSchema = z.string().trim().min(2, 'Ingresá tu nombre completo.').max(120);
export const telefonoSchema = z.string().trim().max(30)
  .regex(/^[+\d\s().-]+$/, 'Ingresá un teléfono válido.')
  .refine((value) => value.replace(/\D/g, '').length >= 6, 'El teléfono debe incluir al menos 6 dígitos.');

export const registroSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  nombre: nombreSchema,
  telefono: telefonoSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Ingresá tu contraseña.')
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Email o contraseña incorrectos.'),
  recordarme: z.boolean().default(false),
});

export type Registro = z.infer<typeof registroSchema>;
