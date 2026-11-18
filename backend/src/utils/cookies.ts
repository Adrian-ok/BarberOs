import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { Usuario } from '../modules/auth/auth.service.js';

export const cookieSesion = 'barberos_sesion';
const opcionesCookie: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/',
};

export function crearSesion(res: Response, usuario: Usuario, recordarme: boolean): void {
  const segundos = (recordarme ? 7 : 1) * 24 * 60 * 60;
  const token = jwt.sign({ rol: usuario.rol }, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: usuario.id,
    expiresIn: segundos,
  });
  res.cookie(cookieSesion, token, { ...opcionesCookie, maxAge: segundos * 1000 });
}

export function borrarSesion(res: Response): void {
  res.clearCookie(cookieSesion, opcionesCookie);
}
