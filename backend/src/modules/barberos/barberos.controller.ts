import type { RequestHandler } from 'express';
import { filtrosBarberosSchema, idBarberoSchema, jornadaBarberoSchema, serviciosBarberoSchema } from './barberos.schemas.js';
import { detalleBarbero, guardarJornada, guardarServicios, listarBarberos } from './barberos.service.js';

export const listar: RequestHandler = async (req, res) => {
  res.json(await listarBarberos(filtrosBarberosSchema.parse(req.query)));
};
export const detalle: RequestHandler = async (req, res) => {
  res.json(await detalleBarbero(idBarberoSchema.parse(req.params.id)));
};
export const servicios: RequestHandler = async (req, res) => {
  const datos = serviciosBarberoSchema.parse(req.body);
  await guardarServicios(idBarberoSchema.parse(req.params.id), datos.servicios);
  res.json({ mensaje: 'Servicios habilitados actualizados.' });
};
export const jornada: RequestHandler = async (req, res) => {
  await guardarJornada(idBarberoSchema.parse(req.params.id), jornadaBarberoSchema.parse(req.body));
  res.json({ mensaje: 'Jornada del día actualizada.' });
};
