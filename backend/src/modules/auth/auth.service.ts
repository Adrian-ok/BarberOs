import bcrypt from 'bcryptjs';
import { pool, query } from '../../db/pool.js';
import { AppError } from '../../utils/app-error.js';
import type { Registro } from './auth.schemas.js';

export type Rol = 'cliente' | 'barbero' | 'administrador';
export interface Usuario {
  id: string;
  email: string;
  rol: Rol;
  nombre: string | null;
  telefono: string | null;
}

interface UsuarioInterno extends Usuario {
  password_hash: string;
  activo: boolean;
  barbero_activo: boolean | null;
}

const selectUsuario = `
  SELECT u.id, u.email, u.rol, u.password_hash, u.activo,
    CASE WHEN u.rol = 'cliente' THEN c.nombre WHEN u.rol = 'barbero' THEN b.nombre END AS nombre,
    CASE WHEN u.rol = 'cliente' THEN c.telefono END AS telefono,
    b.activo AS barbero_activo
  FROM usuarios u
  LEFT JOIN clientes c ON c.usuario_id = u.id
  LEFT JOIN barberos b ON b.usuario_id = u.id
`;

// Mantiene el trabajo de bcrypt también cuando el email no existe.
const dummyHash = bcrypt.hashSync('Credencial-interna-no-utilizable!', 10);

function perfil(usuario: UsuarioInterno): Usuario {
  const { id, email, rol, nombre, telefono } = usuario;
  return { id, email, rol, nombre, telefono };
}

function comprobarActivo(usuario: UsuarioInterno): void {
  if (!usuario.activo || (usuario.rol === 'barbero' && usuario.barbero_activo !== true)) {
    throw new AppError('La cuenta está desactivada.', 403);
  }
}

export async function registrar(datos: Registro): Promise<void> {
  const hash = await bcrypt.hash(datos.password, 10);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<{ id: string }>(
      `INSERT INTO usuarios (email, password_hash, rol) VALUES ($1, $2, 'cliente') RETURNING id`,
      [datos.email, hash],
    );
    await client.query(
      'INSERT INTO clientes (usuario_id, nombre, telefono) VALUES ($1, $2, $3)',
      [result.rows[0]!.id, datos.nombre, datos.telefono],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
      throw new AppError('Ya existe una cuenta con ese email.', 409);
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function iniciarSesion(email: string, password: string): Promise<Usuario> {
  const result = await query<UsuarioInterno>(`${selectUsuario} WHERE lower(u.email) = $1`, [email]);
  const usuario = result.rows[0];
  const coincide = await bcrypt.compare(password, usuario?.password_hash ?? dummyHash);
  if (!usuario || !coincide) throw new AppError('Email o contraseña incorrectos.', 401);
  comprobarActivo(usuario);
  return perfil(usuario);
}

export async function usuarioPorId(id: string): Promise<Usuario> {
  const result = await query<UsuarioInterno>(`${selectUsuario} WHERE u.id = $1`, [id]);
  const usuario = result.rows[0];
  if (!usuario) throw new AppError('La sesión no es válida. Ingresá nuevamente.', 401);
  comprobarActivo(usuario);
  return perfil(usuario);
}
