import type { RequestHandler } from 'express';
import { cambiarClave, cambiarEstado, crearUsuario, editarUsuario, listarUsuarios } from './usuarios.service.js';
import { claveUsuarioSchema, crearUsuarioSchema, estadoUsuarioSchema, filtrosUsuariosSchema, idUsuarioSchema } from './usuarios.schemas.js';

export const listar: RequestHandler = async (req, res) => {
  res.json(await listarUsuarios(filtrosUsuariosSchema.parse(req.query)));
};
export const crear: RequestHandler = async (req, res) => {
  await crearUsuario(crearUsuarioSchema.parse(req.body));
  res.status(201).json({ mensaje: 'Usuario creado.' });
};
export const editar: RequestHandler = async (req, res) => {
  await editarUsuario(idUsuarioSchema.parse(req.params.id), req.body);
  res.json({ mensaje: 'Datos guardados.' });
};
export const estado: RequestHandler = async (req, res) => {
  const { activo } = estadoUsuarioSchema.parse(req.body);
  await cambiarEstado(idUsuarioSchema.parse(req.params.id), activo, req.usuario!.id);
  res.json({ mensaje: activo ? 'Usuario habilitado.' : 'Usuario deshabilitado.' });
};
export const clave: RequestHandler = async (req, res) => {
  const { password } = claveUsuarioSchema.parse(req.body);
  await cambiarClave(idUsuarioSchema.parse(req.params.id), password);
  res.json({ mensaje: 'Contraseña actualizada.' });
};
