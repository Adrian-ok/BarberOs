import { Router } from 'express';
import { healthRoutes } from '../modules/health/health.routes.js';
import { authRoutes } from '../modules/auth/auth.routes.js';
import { usuariosRoutes } from '../modules/usuarios/usuarios.routes.js';
import { serviciosRoutes } from '../modules/servicios/servicios.routes.js';
import { barberosRoutes } from '../modules/barberos/barberos.routes.js';
import { reservasRoutes } from '../modules/reservas/reservas.routes.js';
import { buscarClientesParaBarbero, consultarOpcionesPorBarbero, crearReservaPorBarbero } from '../modules/reservas/reservas.controller.js';
import { consultarAgenda, consultarReservaBarbero } from '../modules/barberos/agenda.js';
import { autenticar, autorizarRoles } from '../middlewares/auth.js';
import { registrarAtencion } from '../modules/barberos/atenciones.js';
import { opcionesReprogramacionBarbero, reprogramarReservaBarbero } from '../modules/barberos/reprogramacion.js';
import { cancelarReservaBarbero } from '../modules/barberos/cancelacion.js';
import { marcarAusenciaReservaBarbero } from '../modules/barberos/ausencia.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/usuarios', usuariosRoutes);
apiRouter.use('/servicios', serviciosRoutes);
apiRouter.use('/barberos', barberosRoutes);
apiRouter.use('/reservas', reservasRoutes);
apiRouter.use('/barbero', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
}, autenticar, autorizarRoles('barbero'));
apiRouter.get('/barbero/agenda', consultarAgenda);
apiRouter.get('/barbero/reservas/clientes', buscarClientesParaBarbero);
apiRouter.get('/barbero/reservas/opciones', consultarOpcionesPorBarbero);
apiRouter.post('/barbero/reservas', crearReservaPorBarbero);
apiRouter.get('/barbero/reservas/:id', consultarReservaBarbero);
apiRouter.post('/barbero/reservas/:id/atencion', registrarAtencion);
apiRouter.post('/barbero/reservas/:id/cancelar', cancelarReservaBarbero);
apiRouter.post('/barbero/reservas/:id/ausencia', marcarAusenciaReservaBarbero);
apiRouter.get('/barbero/reservas/:id/opciones-reprogramacion', opcionesReprogramacionBarbero);
apiRouter.post('/barbero/reservas/:id/reprogramar', reprogramarReservaBarbero);
