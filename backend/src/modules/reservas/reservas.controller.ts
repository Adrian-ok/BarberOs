import type { RequestHandler } from 'express';
import { crearReservaSchema, filtrosReservasSchema, idReservaSchema, opcionesReservaSchema } from './reservas.schemas.js';
import { crearReserva, detalleReserva, listarReservas, opcionesReserva } from './reservas.service.js';

export const opciones: RequestHandler = async (req, res) => {
  res.json(await opcionesReserva(opcionesReservaSchema.parse(req.query), req.usuario!.id));
};

export const crear: RequestHandler = async (req, res) => {
  res.status(201).json(await crearReserva(crearReservaSchema.parse(req.body), req.usuario!.id));
};

export const listar: RequestHandler = async (req, res) => {
  res.json(await listarReservas(req.usuario!.id, filtrosReservasSchema.parse(req.query).pagina));
};

export const detalle: RequestHandler = async (req, res) => {
  res.json(await detalleReserva(idReservaSchema.parse(req.params.id), req.usuario!.id));
};
