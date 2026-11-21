import type { RequestHandler } from 'express';
import { datosServicioSchema, estadoServicioSchema, filtrosServiciosSchema, idServicioSchema } from './servicios.schemas.js';
import { cambiarEstadoServicio, crearServicio, editarServicio, listarServicios } from './servicios.service.js';

export const listar: RequestHandler = async (req, res) => {
  res.json(await listarServicios(filtrosServiciosSchema.parse(req.query)));
};
export const crear: RequestHandler = async (req, res) => {
  await crearServicio(datosServicioSchema.parse(req.body));
  res.status(201).json({ mensaje: 'Servicio creado.' });
};
export const editar: RequestHandler = async (req, res) => {
  await editarServicio(idServicioSchema.parse(req.params.id), datosServicioSchema.parse(req.body));
  res.json({ mensaje: 'Servicio actualizado.' });
};
export const estado: RequestHandler = async (req, res) => {
  const { activo } = estadoServicioSchema.parse(req.body);
  await cambiarEstadoServicio(idServicioSchema.parse(req.params.id), activo);
  res.json({ mensaje: activo ? 'Servicio reactivado.' : 'Servicio desactivado.' });
};
