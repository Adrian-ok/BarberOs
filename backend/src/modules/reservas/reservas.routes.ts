import { Router } from 'express';
import { autenticar, autorizarRoles } from '../../middlewares/auth.js';
import { crear, detalle, listar, opciones } from './reservas.controller.js';

export const reservasRoutes = Router();
reservasRoutes.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
reservasRoutes.use(autenticar, autorizarRoles('cliente'));
reservasRoutes.get('/opciones', opciones);
reservasRoutes.post('/', crear);
reservasRoutes.get('/', listar);
reservasRoutes.get('/:id', detalle);
