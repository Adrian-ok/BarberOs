import type { Route } from "./+types/barbero-historial-exportar";
import { api, apiHistorial, errorApi, filtrosHistorialAtenciones } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  await requerirRol(request, params.barberoId ? "administrador" : "barbero");
  const filtros = filtrosHistorialAtenciones(new URL(request.url).searchParams);
  const response = await api(request, `${apiHistorial(params.barberoId)}/exportar?${new URLSearchParams(filtros)}`, undefined, request.signal);
  if (!response.ok) {
    const error = await errorApi(response);
    return new Response(error.campos?.hasta ?? error.message, {
      status: response.status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const headers = new Headers({ "Cache-Control": "no-store" });
  for (const nombre of ["Content-Type", "Content-Disposition"]) {
    const valor = response.headers.get(nombre);
    if (valor) headers.set(nombre, valor);
  }
  return new Response(response.body, { headers });
}
