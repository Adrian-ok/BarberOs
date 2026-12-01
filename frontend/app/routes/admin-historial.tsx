import { data, useMatches, useNavigate, useOutlet } from "react-router";
import type { Route } from "./+types/admin-historial";
import { PaginaAdmin } from "../components/pagina-admin";
import { api, errorApi, filtrosHistorialAtenciones } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";

interface OpcionBarbero { id: string; nombre: string; activo: boolean }

export function meta() { return [{ title: "Historial de atenciones — BarberOs" }]; }
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });

export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "administrador");
  const response = await api(request, "/barberos/opciones-historial");
  const filtros = filtrosHistorialAtenciones(new URL(request.url).searchParams);
  if (!response.ok) return data({ filtros, opciones: [], error: (await errorApi(response)).message }, { status: response.status });
  return { filtros, opciones: await response.json() as OpcionBarbero[], error: null };
}

export default function HistorialAdmin({ loaderData }: Route.ComponentProps) {
  const { filtros, opciones, error } = loaderData;
  const contenido = useOutlet();
  const params = useMatches().at(-1)?.params;
  const navegar = useNavigate();
  const barberoId = params?.barberoId?.toLowerCase() ?? "";
  const seleccionado = opciones.find((opcion) => opcion.id === barberoId);
  const etiqueta = (opcion: OpcionBarbero) => `${opcion.nombre}${opcion.activo ? "" : " (inactivo)"}`;

  function elegirBarbero(id: string) {
    const consulta = new URLSearchParams();
    for (const [campo, valor] of Object.entries(filtros)) if (valor) consulta.set(campo, valor);
    navegar(`/admin/historial${id ? `/${id}` : ""}${consulta.size ? `?${consulta}` : ""}`);
  }

  return <PaginaAdmin titulo={params?.id ? "Detalle de atención" : "Historial de atenciones"}>
    {error ? <p role="alert">{error}</p> : <>
      {params?.id ? <p className="mb-4 text-sm">Barbero: <strong>{seleccionado ? etiqueta(seleccionado) : "No disponible"}</strong></p>
        : <label className="mb-5 block max-w-sm text-sm font-medium">Barbero
          <select value={barberoId} onChange={(event) => elegirBarbero(event.target.value)}
            className="mt-2 block min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base dark:border-white/20 dark:bg-gray-950">
            <option value="">Sin selección</option>
            {barberoId && !seleccionado && <option value={barberoId} disabled>Barbero no disponible</option>}
            {opciones.map((opcion) => <option key={opcion.id} value={opcion.id}>{etiqueta(opcion)}</option>)}
          </select>
        </label>}
      {contenido ?? <p role="status" className="border-t border-neutral-200 py-8 text-sm dark:border-white/15">
        {opciones.length ? "Elegí un barbero para ver su historial." : "No hay barberos para consultar."}
      </p>}
    </>}
  </PaginaAdmin>;
}
