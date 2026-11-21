import { Router } from 'express';
import { autenticar, autorizarRoles } from '../../middlewares/auth.js';
import { detalle, jornada, listar, servicios } from './barberos.controller.js';

export const barberosRoutes = Router();
barberosRoutes.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
barberosRoutes.use(autenticar, autorizarRoles('administrador'));
barberosRoutes.get('/', listar);
barberosRoutes.get('/:id', detalle);
barberosRoutes.post('/:id/servicios', servicios);
barberosRoutes.post('/:id/jornada', jornada);
