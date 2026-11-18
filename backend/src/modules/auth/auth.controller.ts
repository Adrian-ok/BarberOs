import type { RequestHandler } from 'express';
import { loginSchema, registroSchema } from './auth.schemas.js';
import { iniciarSesion, registrar } from './auth.service.js';
import { borrarSesion, crearSesion } from '../../utils/cookies.js';

export const registro: RequestHandler = async (req, res) => {
  await registrar(registroSchema.parse(req.body));
  res.status(201).json({ mensaje: 'Cuenta creada. Ingresá con tu contraseña.' });
};

export const login: RequestHandler = async (req, res) => {
  const datos = loginSchema.parse(req.body);
  const usuario = await iniciarSesion(datos.email, datos.password);
  crearSesion(res, usuario, datos.recordarme);
  res.json({ usuario });
};

export const logout: RequestHandler = (_req, res) => {
  borrarSesion(res);
  res.status(204).end();
};

export const me: RequestHandler = (req, res) => {
  res.json({ usuario: req.usuario });
};
