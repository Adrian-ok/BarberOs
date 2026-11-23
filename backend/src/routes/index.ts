import { Router } from 'express';
import { healthRoutes } from '../modules/health/health.routes.js';
import { authRoutes } from '../modules/auth/auth.routes.js';
import { usuariosRoutes } from '../modules/usuarios/usuarios.routes.js';
import { serviciosRoutes } from '../modules/servicios/servicios.routes.js';
import { barberosRoutes } from '../modules/barberos/barberos.routes.js';
import { reservasRoutes } from '../modules/reservas/reservas.routes.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/usuarios', usuariosRoutes);
apiRouter.use('/servicios', serviciosRoutes);
apiRouter.use('/barberos', barberosRoutes);
apiRouter.use('/reservas', reservasRoutes);
