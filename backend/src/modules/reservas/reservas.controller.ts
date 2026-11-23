import type { RequestHandler } from 'express';
import { cancelarReservaSchema, crearReservaSchema, filtrosReservasSchema, idReservaSchema, opcionesReservaSchema, reprogramarReservaSchema } from './reservas.schemas.js';
import { cancelarReserva, crearReserva, detalleReserva, listarReservas, opcionesReserva, reprogramarReserva } from './reservas.service.js';

export const opciones: RequestHandler = async (req, res) => {
  res.json(await opcionesReserva(opcionesReservaSchema.parse(req.query), req.usuario!.id));
};

export const crear: RequestHandler = async (req, res) => {
  res.status(201).json(await crearReserva(crearReservaSchema.parse(req.body), req.usuario!.id));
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
