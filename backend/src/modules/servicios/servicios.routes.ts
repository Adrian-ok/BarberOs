import { Router } from 'express';
import { autenticar, autorizarRoles } from '../../middlewares/auth.js';
import { crear, editar, estado, listar } from './servicios.controller.js';

export const serviciosRoutes = Router();
serviciosRoutes.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
serviciosRoutes.use(autenticar, autorizarRoles('administrador'));
serviciosRoutes.get('/', listar);
serviciosRoutes.post('/', crear);
serviciosRoutes.post('/:id/editar', editar);
serviciosRoutes.post('/:id/estado', estado);
