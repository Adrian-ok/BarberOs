import { useCallback, useState } from "react";
import { data, Form, Link, replace, useNavigation, useRevalidator } from "react-router";
import type { Route } from "./+types/admin-servicios";
import { api, errorApi, type ErrorApi, type ListadoServicios } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaAdmin } from "../components/pagina-admin";
import { FormularioServicio, type OperacionServicio } from "../components/formulario-servicio";

export function meta() { return [{ title: "Servicios — BarberOs" }]; }

type Filtros = { busqueda: string; estado: string };
function urlServicios(filtros: Filtros, pagina = 1) {
  const params = new URLSearchParams();
  for (const [campo, valor] of Object.entries(filtros)) {
    if (valor) params.set(campo, valor);
  }
  if (pagina > 1) params.set("pagina", String(pagina));
  return `/admin/servicios${params.size ? `?${params}` : ""}`;
}

export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "administrador");
  const params = new URL(request.url).searchParams;
  const filtros: Filtros = { busqueda: (params.get("busqueda") ?? "").trim(), estado: params.get("estado") ?? "" };
  const pagina = params.get("pagina") ?? "1";
  const response = await api(request, `/servicios?${new URLSearchParams({ ...filtros, pagina })}`);
  const vacio: ListadoServicios = { servicios: [], paginacion: { pagina: 1, porPagina: 10, total: 0, totalPaginas: 1 } };
  if (!response.ok) return data({ ...vacio, filtros, error: (await errorApi(response)).message },
    { status: response.status, headers: { "Cache-Control": "no-store" } });
  const body = await response.json() as ListadoServicios;
  if (Number(pagina) !== body.paginacion.pagina) throw replace(urlServicios(filtros, body.paginacion.pagina));
  return data({ ...body, filtros, error: null }, { headers: { "Cache-Control": "no-store" } });
}

export async function action({ request }: Route.ActionArgs) {
  await requerirRol(request, "administrador");
  const form = await request.formData();
  const operacion = String(form.get("operacion") ?? "");
  const id = String(form.get("id") ?? "");
  const fallo = (error: ErrorApi["error"], status: number) => data({ error, mensaje: null }, { status });
  if (operacion !== "crear" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return fallo({ message: "El identificador de servicio no es válido." }, 400);
  }
  let ruta: string;
  let body: Record<string, unknown>;
  if (operacion === "crear" || operacion === "editar") {
    ruta = operacion === "crear" ? "/servicios" : `/servicios/${id}/editar`;
    body = {
      nombre: String(form.get("nombre") ?? ""),
      precio_referencia: String(form.get("precio_referencia") ?? ""),
      duracion_minutos: String(form.get("duracion_minutos") ?? ""),
    };
  } else if (operacion === "estado") {
    if (!["true", "false"].includes(String(form.get("activo")))) return fallo({ message: "El estado no es válido." }, 400);
    ruta = `/servicios/${id}/estado`;
    body = { activo: form.get("activo") === "true" };
  } else {
    return fallo({ message: "La operación no es válida." }, 400);
  }
  const response = await api(request, ruta, body);
  if (!response.ok) return fallo(await errorApi(response), response.status);
  const resultado = await response.json() as { mensaje: string };
  return data({ error: null, mensaje: resultado.mensaje });
}

const formatoPrecio = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const claseFiltro = "w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/20 dark:border-white/20 dark:bg-gray-950 dark:focus:border-blue-400";
const clasePagina = "rounded-full border border-neutral-300 px-4 py-3 dark:border-white/20";

export default function Servicios({ loaderData }: Route.ComponentProps) {
  const [operacion, setOperacion] = useState<OperacionServicio | null>(null);
  const [mensaje, setMensaje] = useState("");
  const revalidator = useRevalidator();
  const navegacion = useNavigation();
  const { filtros, paginacion } = loaderData;
  const cargando = navegacion.state !== "idle";
  const hayFiltros = Object.values(filtros).some(Boolean);
  const cerrar = useCallback(() => setOperacion(null), []);
  const completado = useCallback((texto: string) => { setOperacion(null); setMensaje(texto); }, []);
  function abrir(nueva: OperacionServicio) { setMensaje(""); setOperacion(nueva); }

  return <PaginaAdmin titulo="Servicios">
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
      <p className="max-w-xl text-neutral-600 dark:text-neutral-400">Administrá los servicios, sus precios de referencia y su duración.</p>
      <button onClick={() => abrir({ tipo: "crear" })} className="rounded-full bg-blue-700 px-6 py-3 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500">Crear servicio</button>
    </div>
    <Form key={JSON.stringify(filtros)} method="get" action="/admin/servicios" role="search" aria-label="Filtrar servicios"
      className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_12rem_auto] lg:items-end">
      <div>
        <label htmlFor="busqueda" className="mb-2 block text-sm font-medium">Nombre del servicio</label>
        <input id="busqueda" name="busqueda" type="search" maxLength={120} defaultValue={filtros.busqueda}
          placeholder="Buscar servicio" className={claseFiltro} />
      </div>
      <div>
        <label htmlFor="filtro-estado" className="mb-2 block text-sm font-medium">Estado</label>
        <select id="filtro-estado" name="estado" defaultValue={filtros.estado} className={claseFiltro}>
          <option value="">Todos los estados</option>
          <option value="activo">Activo</option>
          <option value="inactivo">Inactivo</option>
        </select>
      </div>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={cargando} className="rounded-full bg-blue-700 px-6 py-3 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500">Filtrar</button>
        <Link to="/admin/servicios" onClick={(event) => event.currentTarget.closest("form")?.reset()}
          className="py-3 text-sm text-blue-700 underline underline-offset-4 dark:text-blue-400">Limpiar</Link>
      </div>
    </Form>
    <div role="status" className="mb-4 text-sm text-blue-700 dark:text-blue-400">{mensaje}</div>
    {loaderData.error ? <div role="alert" className="rounded-xl border border-red-200 p-5 dark:border-red-400/30">
      <p>{loaderData.error}</p>
      <button onClick={() => revalidator.revalidate()} disabled={revalidator.state !== "idle"} className="mt-3 underline">Reintentar</button>
    </div> : <>
      <div role="region" aria-label="Tabla de servicios con desplazamiento horizontal" tabIndex={0} aria-busy={cargando}
        className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400">
        <table aria-label="Catálogo de servicios" className="w-full min-w-[760px] table-fixed text-left text-sm">
          <colgroup><col className="w-[29%]" /><col className="w-[23%]" /><col className="w-[15%]" /><col className="w-[16%]" /><col className="w-[17%]" /></colgroup>
          <thead className="border-b border-neutral-200 text-neutral-600 dark:border-white/15 dark:text-neutral-400">
            <tr>{["Servicio", "Precio de referencia", "Duración", "Estado", "Acciones"].map((titulo) =>
              <th key={titulo} scope="col" className="px-3 py-4 font-medium first:pl-0">{titulo}</th>)}</tr>
          </thead>
          <tbody>
            {loaderData.servicios.map((servicio) => <tr key={servicio.id} className="border-b border-neutral-200 dark:border-white/15">
              <td className="break-words py-5 pr-3 text-base font-medium">{servicio.nombre}</td>
              <td className="px-3 py-5 tabular-nums">{formatoPrecio.format(Number(servicio.precio_referencia))}</td>
              <td className="px-3 py-5">{servicio.duracion_minutos} min</td>
              <td className="px-3 py-5">
                <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${servicio.activo ? "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200" : "bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300"}`}>
                  {servicio.activo ? "Activo" : "Inactivo"}
                </span>
              </td>
              <td className="py-5 pl-3">
                <div className="flex gap-1">
                  <BotonAccion tipo="editar" etiqueta={`Editar ${servicio.nombre}`} onClick={() => abrir({ tipo: "editar", servicio })} />
                  <BotonAccion tipo={servicio.activo ? "desactivar" : "reactivar"} etiqueta={`${servicio.activo ? "Desactivar" : "Reactivar"} ${servicio.nombre}`}
                    onClick={() => abrir({ tipo: "estado", servicio })} />
                </div>
              </td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {loaderData.servicios.length === 0 ? <p className="py-10 text-neutral-600 dark:text-neutral-400">
        {hayFiltros ? "No hay servicios que coincidan con los filtros." : "Todavía no hay servicios. Creá el primero para comenzar el catálogo."}
      </p> : null}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
        <p aria-live="polite" className="text-neutral-600 dark:text-neutral-400">
          {paginacion.total === 0 ? "0 servicios" : `Mostrando ${(paginacion.pagina - 1) * paginacion.porPagina + 1}–${Math.min(paginacion.pagina * paginacion.porPagina, paginacion.total)} de ${paginacion.total} servicios`}
        </p>
        <nav aria-label="Paginación de servicios" className="flex flex-wrap items-center gap-3">
          {paginacion.pagina > 1 ? <Link to={urlServicios(filtros, paginacion.pagina - 1)} className={clasePagina}>Anterior</Link>
            : <span aria-disabled="true" className={`${clasePagina} opacity-40`}>Anterior</span>}
          <span>Página {paginacion.pagina} de {paginacion.totalPaginas}</span>
          {paginacion.pagina < paginacion.totalPaginas ? <Link to={urlServicios(filtros, paginacion.pagina + 1)} className={clasePagina}>Siguiente</Link>
            : <span aria-disabled="true" className={`${clasePagina} opacity-40`}>Siguiente</span>}
        </nav>
      </div>
    </>}
    {operacion ? <FormularioServicio operacion={operacion} onCerrar={cerrar} onCompletado={completado} /> : null}
  </PaginaAdmin>;
}

function BotonAccion({ tipo, etiqueta, onClick }: {
  tipo: "editar" | "desactivar" | "reactivar"; etiqueta: string; onClick: () => void;
}) {
  return <button type="button" onClick={onClick} aria-label={etiqueta} title={etiqueta}
    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-700 dark:text-blue-400 dark:hover:bg-blue-950 dark:focus-visible:outline-blue-400">
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      {tipo === "editar" ? <><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z" /><path d="M13 20h7" /></>
        : <><circle cx="12" cy="12" r="9" />{tipo === "reactivar" ? <path d="m8 12 3 3 5-6" /> : <path d="m6 6 12 12" />}</>}
    </svg>
  </button>;
}
