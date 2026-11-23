import { redirect } from "react-router";
import { api, type Usuario } from "./api.server";

export function homePorRol(rol: Usuario["rol"]): string {
  return rol === "administrador" ? "/admin" : rol === "barbero" ? "/barbero" : "/cliente";
}

export function redirectSeguro(destino: string | null, fallback: string): string {
  if (!destino?.startsWith("/") || destino.startsWith("//") || /[\\\u0000-\u0020]/.test(destino)) {
    return fallback;
  }
  const url = new URL(destino, "http://local");
  if (url.origin !== "http://local" || url.pathname.startsWith("//")
    || ["/login", "/registro", "/logout"].includes(url.pathname)) {
    return fallback;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export async function obtenerUsuario(request: Request): Promise<Usuario | null> {
  if (!request.headers.get("Cookie")?.includes("barberos_sesion=")) return null;
  const response = await api(request, "/auth/me");
  if (!response.ok) {
    if (response.status >= 500) console.error("[sesion] No se pudo consultar la sesión.");
    return null;
  }
  const body = await response.json() as { usuario: Usuario };
  return body.usuario;
}

export async function requerirUsuario(request: Request): Promise<Usuario> {
  const usuario = await obtenerUsuario(request);
  if (!usuario) {
    const url = new URL(request.url);
    // Las navegaciones de React Router consultan .data, pero el login debe volver a la pantalla.
    url.pathname = url.pathname.replace(/\.data$/, "");
    url.searchParams.delete("_routes");
    throw redirect(`/login?${new URLSearchParams({ redirectTo: url.pathname + url.search })}`);
  }
  return usuario;
}

export async function requerirRol(request: Request, rol: Usuario["rol"]): Promise<Usuario> {
  const usuario = await requerirUsuario(request);
  if (usuario.rol !== rol) throw redirect(homePorRol(usuario.rol));
  return usuario;
}

export async function requerirAnonimo(request: Request): Promise<void> {
  const usuario = await obtenerUsuario(request);
  if (usuario) throw redirect(homePorRol(usuario.rol));
}
