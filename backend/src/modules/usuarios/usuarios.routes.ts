import { Router } from 'express';
import { autenticar, autorizarRoles } from '../../middlewares/auth.js';
import { clave, crear, editar, estado, listar } from './usuarios.controller.js';

export const usuariosRoutes = Router();
usuariosRoutes.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
usuariosRoutes.use(autenticar, autorizarRoles('administrador'));
usuariosRoutes.get('/', listar);
usuariosRoutes.post('/', crear);
usuariosRoutes.post('/:id/editar', editar);
usuariosRoutes.post('/:id/estado', estado);
usuariosRoutes.post('/:id/clave', clave);
