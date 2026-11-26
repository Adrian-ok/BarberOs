import type { Route } from "./+types/barbero-historial-exportar";
import { api, errorApi, filtrosHistorialAtenciones } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";

export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "barbero");
  const filtros = filtrosHistorialAtenciones(new URL(request.url).searchParams);
  const response = await api(request, `/barbero/historial/exportar?${new URLSearchParams(filtros)}`, undefined, request.signal);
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
