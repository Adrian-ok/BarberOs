import { data, Form, Link, replace, useNavigation, useRevalidator } from "react-router";
import type { Route } from "./+types/admin-barberos";
import { api, errorApi, type ListadoBarberos } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaAdmin } from "../components/pagina-admin";

export function meta() { return [{ title: "Barberos — BarberOs" }]; }
type Filtros = { busqueda: string; estado: string };
function consultaBarberos(filtros: Filtros, pagina = 1) {
  const params = new URLSearchParams();
  for (const [campo, valor] of Object.entries(filtros)) if (valor) params.set(campo, valor);
  if (pagina > 1) params.set("pagina", String(pagina));
  return params.size ? `?${params}` : "";
}

export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "administrador");
  const params = new URL(request.url).searchParams;
  const filtros: Filtros = { busqueda: (params.get("busqueda") ?? "").trim(), estado: params.get("estado") ?? "" };
  const pagina = params.get("pagina") ?? "1";
  const response = await api(request, `/barberos?${new URLSearchParams({ ...filtros, pagina })}`);
  const vacio: ListadoBarberos = { barberos: [], paginacion: { pagina: 1, porPagina: 10, total: 0, totalPaginas: 1 } };
  if (!response.ok) return data({ ...vacio, filtros, error: (await errorApi(response)).message },
    { status: response.status, headers: { "Cache-Control": "no-store" } });
  const body = await response.json() as ListadoBarberos;
  if (Number(pagina) !== body.paginacion.pagina) throw replace(`/admin/barberos${consultaBarberos(filtros, body.paginacion.pagina)}`);
  return data({ ...body, filtros, error: null }, { headers: { "Cache-Control": "no-store" } });
}

const claseFiltro = "w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/20 dark:border-white/20 dark:bg-gray-950 dark:focus:border-blue-400";
const clasePagina = "rounded-full border border-neutral-300 px-4 py-3 dark:border-white/20";

export default function Barberos({ loaderData }: Route.ComponentProps) {
  const { filtros, paginacion } = loaderData;
  const revalidator = useRevalidator();
  const cargando = useNavigation().state !== "idle";
  const hayFiltros = Object.values(filtros).some(Boolean);
  return <PaginaAdmin titulo="Barberos">
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
      <p className="max-w-xl text-neutral-600 dark:text-neutral-400">Configurá qué servicios realiza cada barbero y su jornada semanal.</p>
      <Link to="/admin/usuarios?rol=barbero" className="py-3 text-sm text-blue-700 underline dark:text-blue-400">Gestionar cuentas en Usuarios</Link>
    </div>
    <Form key={JSON.stringify(filtros)} method="get" action="/admin/barberos" role="search" aria-label="Filtrar barberos"
      className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_12rem_auto] lg:items-end">
      <div>
        <label htmlFor="busqueda" className="mb-2 block text-sm font-medium">Nombre o correo</label>
        <input id="busqueda" name="busqueda" type="search" maxLength={254} defaultValue={filtros.busqueda} placeholder="Buscar barbero" className={claseFiltro} />
      </div>
      <div>
        <label htmlFor="filtro-estado" className="mb-2 block text-sm font-medium">Estado</label>
        <select id="filtro-estado" name="estado" defaultValue={filtros.estado} className={claseFiltro}>
          <option value="">Todos los estados</option><option value="activo">Activo</option><option value="inactivo">Inactivo</option>
        </select>
      </div>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={cargando} className="rounded-full bg-blue-700 px-6 py-3 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500">Filtrar</button>
        <Link to="/admin/barberos" onClick={(event) => event.currentTarget.closest("form")?.reset()} className="py-3 text-sm text-blue-700 underline dark:text-blue-400">Limpiar</Link>
      </div>
    </Form>
    {loaderData.error ? <div role="alert" className="rounded-xl border border-red-200 p-5 dark:border-red-400/30">
      <p>{loaderData.error}</p><button onClick={() => revalidator.revalidate()} disabled={revalidator.state !== "idle"} className="mt-3 underline">Reintentar</button>
    </div> : <>
      <div role="region" aria-label="Tabla de barberos con desplazamiento horizontal" tabIndex={0} aria-busy={cargando}
        className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400">
        <table aria-label="Barberos de la barbería" className="w-full min-w-[760px] table-fixed text-left text-sm">
          <colgroup><col className="w-[35%]" /><col className="w-[15%]" /><col className="w-[18%]" /><col className="w-[17%]" /><col className="w-[15%]" /></colgroup>
          <thead className="border-b border-neutral-200 text-neutral-600 dark:border-white/15 dark:text-neutral-400">
            <tr>{["Barbero", "Estado", "Servicios habilitados", "Días con jornada", "Acciones"].map((titulo) =>
              <th key={titulo} scope="col" className="px-3 py-4 font-medium first:pl-0">{titulo}</th>)}</tr>
          </thead>
          <tbody>{loaderData.barberos.map((barbero) => <tr key={barbero.id} className="border-b border-neutral-200 dark:border-white/15">
            <td className="py-5 pr-3"><span className="block break-words text-base font-medium">{barbero.nombre}</span>
              <span className="mt-1 block break-words text-neutral-600 dark:text-neutral-400">{barbero.email}</span></td>
            <td className="px-3 py-5">{barbero.activo ? "Activo" : "Inactivo"}</td>
            <td className="px-3 py-5">{barbero.servicios_habilitados}</td>
            <td className="px-3 py-5">{barbero.dias_laborales} de 6</td>
            <td className="py-5 pl-3">
              <Link to={`/admin/barberos/${barbero.id}${consultaBarberos(filtros, paginacion.pagina)}`}
                aria-label={`Configurar ${barbero.nombre}`} title={`Configurar ${barbero.nombre}`}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-700 dark:text-blue-400 dark:hover:bg-blue-950">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="h-5 w-5">
                  <path d="M4 6h16M4 12h16M4 18h16" /><path d="M8 3v6m8 0v6M10 15v6" />
                </svg>
              </Link>
            </td>
          </tr>)}</tbody>
        </table>
      </div>
      {loaderData.barberos.length === 0 ? <p className="py-10 text-neutral-600 dark:text-neutral-400">
        {hayFiltros ? "No hay barberos que coincidan con los filtros." : "Todavía no hay barberos. Creá sus cuentas desde Usuarios."}
      </p> : null}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
        <p aria-live="polite" className="text-neutral-600 dark:text-neutral-400">
          {paginacion.total === 0 ? "0 barberos" : `Mostrando ${(paginacion.pagina - 1) * 10 + 1}–${Math.min(paginacion.pagina * 10, paginacion.total)} de ${paginacion.total} barberos`}
        </p>
        <nav aria-label="Paginación de barberos" className="flex flex-wrap items-center gap-3">
          {paginacion.pagina > 1 ? <Link to={`/admin/barberos${consultaBarberos(filtros, paginacion.pagina - 1)}`} className={clasePagina}>Anterior</Link>
            : <span aria-disabled="true" className={`${clasePagina} opacity-40`}>Anterior</span>}
          <span>Página {paginacion.pagina} de {paginacion.totalPaginas}</span>
          {paginacion.pagina < paginacion.totalPaginas ? <Link to={`/admin/barberos${consultaBarberos(filtros, paginacion.pagina + 1)}`} className={clasePagina}>Siguiente</Link>
            : <span aria-disabled="true" className={`${clasePagina} opacity-40`}>Siguiente</span>}
        </nav>
      </div>
    </>}
  </PaginaAdmin>;
}
