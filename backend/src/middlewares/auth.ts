import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { usuarioPorId, type Rol } from '../modules/auth/auth.service.js';
import { AppError } from '../utils/app-error.js';
import { borrarSesion, cookieSesion } from '../utils/cookies.js';

const payloadSchema = z.object({
  sub: z.uuid(),
  rol: z.enum(['cliente', 'barbero', 'administrador']),
  exp: z.number(),
});

export const autenticar: RequestHandler = async (req, res, next) => {
  const token: unknown = req.cookies?.[cookieSesion];
  let id: string;
  try {
    if (typeof token !== 'string') throw new Error('Cookie ausente');
    id = payloadSchema.parse(jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] })).sub;
  } catch {
    borrarSesion(res);
    throw new AppError('La sesión no es válida. Ingresá nuevamente.', 401);
  }
  // El estado y el rol actuales se consultan en la base, no se confía en el rol del JWT.
  req.usuario = await usuarioPorId(id);
  next();
};

export function autorizarRoles(...roles: Rol[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.usuario) throw new AppError('Ingresá para continuar.', 401);
    if (!roles.includes(req.usuario.rol)) throw new AppError('No tenés permiso para acceder.', 403);
    next();
  };
}
