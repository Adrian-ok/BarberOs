import { Router } from 'express';
import { healthRoutes } from '../modules/health/health.routes.js';
import { authRoutes } from '../modules/auth/auth.routes.js';
import { usuariosRoutes } from '../modules/usuarios/usuarios.routes.js';
import { serviciosRoutes } from '../modules/servicios/servicios.routes.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/usuarios', usuariosRoutes);
apiRouter.use('/servicios', serviciosRoutes);
