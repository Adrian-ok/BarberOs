import { Router } from 'express';
import { autenticar, autorizarRoles } from '../../middlewares/auth.js';
import { cancelar, crear, detalle, listar, opciones, opcionesReprogramacion, reprogramar } from './reservas.controller.js';

export const reservasRoutes = Router();
reservasRoutes.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
reservasRoutes.use(autenticar, autorizarRoles('cliente'));
reservasRoutes.get('/opciones', opciones);
reservasRoutes.post('/', crear);
reservasRoutes.get('/', listar);
reservasRoutes.get('/:id/opciones', opcionesReprogramacion);
reservasRoutes.post('/:id/reprogramar', reprogramar);
reservasRoutes.post('/:id/cancelar', cancelar);
reservasRoutes.get('/:id', detalle);
