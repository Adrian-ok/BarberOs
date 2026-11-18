import { Router } from 'express';
import { env } from '../../config/env.js';
import { autenticar } from '../../middlewares/auth.js';
import { AppError } from '../../utils/app-error.js';
import { login, logout, me, registro } from './auth.controller.js';

export const authRoutes = Router();

authRoutes.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.headers.origin && req.headers.origin !== env.CORS_ORIGIN) {
    throw new AppError('Origen de la solicitud no permitido.', 403);
  }
  next();
});
authRoutes.post('/register', registro);
authRoutes.post('/login', login);
authRoutes.post('/logout', logout);
authRoutes.get('/me', autenticar, me);
