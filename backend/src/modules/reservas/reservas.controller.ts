import type { RequestHandler } from 'express';
import { barberoDeAgenda } from '../barberos/barberos.service.js';
import {
  buscarClientesReservaSchema, cancelarReservaSchema, crearPorBarberoSchema, crearReservaSchema,
  filtrosReservasSchema, idReservaSchema, opcionesPorBarberoSchema, opcionesReservaSchema, reprogramarReservaSchema,
} from './reservas.schemas.js';
import {
  buscarClientesReserva, cancelarReserva, crearPorBarbero, crearReserva, detalleReserva,
  listarReservas, opcionesPorBarbero, opcionesReserva, reprogramarReserva,
} from './reservas.service.js';

export const opciones: RequestHandler = async (req, res) => {
  res.json(await opcionesReserva(opcionesReservaSchema.parse(req.query), req.usuario!.id));
};

export const crear: RequestHandler = async (req, res) => {
  res.status(201).json(await crearReserva(crearReservaSchema.parse(req.body), req.usuario!.id));
};

export const buscarClientesParaBarbero: RequestHandler = async (req, res) => {
  await barberoDeAgenda(req);
  res.json(await buscarClientesReserva(buscarClientesReservaSchema.parse(req.query).q));
};

export const consultarOpcionesPorBarbero: RequestHandler = async (req, res) => {
  const { cliente, servicio } = opcionesPorBarberoSchema.parse(req.query);
  res.json(await opcionesPorBarbero(await barberoDeAgenda(req), cliente, servicio));
};

export const crearReservaPorBarbero: RequestHandler = async (req, res) => {
  const barbero = await barberoDeAgenda(req);
  res.status(201).json(await crearPorBarbero(crearPorBarberoSchema.parse(req.body), barbero, req.usuario!));
};

export const opcionesReprogramacion: RequestHandler = async (req, res) => {
  res.json(await opcionesReserva(opcionesReservaSchema.parse(req.query), req.usuario!.id,
    idReservaSchema.parse(req.params.id)));
};

export const reprogramar: RequestHandler = async (req, res) => {
  res.json(await reprogramarReserva(idReservaSchema.parse(req.params.id),
    reprogramarReservaSchema.parse(req.body), req.usuario!.id));
};

export const cancelar: RequestHandler = async (req, res) => {
  res.json(await cancelarReserva(idReservaSchema.parse(req.params.id),
    cancelarReservaSchema.parse(req.body), req.usuario!.id));
};

export const listar: RequestHandler = async (req, res) => {
  res.json(await listarReservas(req.usuario!.id, filtrosReservasSchema.parse(req.query).pagina));
};

export const detalle: RequestHandler = async (req, res) => {
  res.json(await detalleReserva(idReservaSchema.parse(req.params.id), req.usuario!.id));
};
