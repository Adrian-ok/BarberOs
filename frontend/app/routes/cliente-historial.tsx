import { data, Link, replace, useRevalidator } from "react-router";
import type { Route } from "./+types/cliente-historial";
import { api, errorApi, type ListadoReservas } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaCliente } from "../components/pagina-cliente";
import { EstadoReserva } from "../components/estado-reserva";
import { fechaReserva } from "../components/flujo-reserva";

export function meta() { return [{ title: "Historial de reservas — BarberOs" }]; }

const vacio: ListadoReservas = {
  reservas: [],
  paginacion: { pagina: 1, porPagina: 10, total: 0, totalPaginas: 1 },
};
const clasePagina = "rounded-full border border-neutral-300 px-4 py-3 dark:border-white/20";
const formatoFecha = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", year: "numeric",
});
const fechaTabla = (fecha: string) => formatoFecha.format(new Date(`${fecha}T12:00:00-03:00`));
const urlHistorial = (pagina: number) => `/cliente/historial${pagina > 1 ? `?pagina=${pagina}` : ""}`;

export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "cliente");
  const pagina = new URL(request.url).searchParams.get("pagina") ?? "1";
  const response = await api(request, `/reservas?${new URLSearchParams({ pagina })}`);
  if (!response.ok) {
    return data({ ...vacio, error: (await errorApi(response)).message },
      { status: response.status, headers: { "Cache-Control": "no-store" } });
  }
  const body = await response.json() as ListadoReservas;
  if (Number(pagina) !== body.paginacion.pagina) throw replace(urlHistorial(body.paginacion.pagina));
  return data({ ...body, error: null }, { headers: { "Cache-Control": "no-store" } });
}

export default function Historial({ loaderData }: Route.ComponentProps) {
  const revalidator = useRevalidator();
  const { reservas, paginacion, error } = loaderData;
  return <PaginaCliente titulo="Historial de reservas" descripcion="Tus próximos turnos aparecen primero; después, los anteriores.">
    {error ? <div role="alert" className="rounded-xl border border-red-200 p-5 dark:border-red-400/30">
      <p>{error}</p>
      <button type="button" onClick={() => revalidator.revalidate()} disabled={revalidator.state !== "idle"} className="mt-3 underline">
        Reintentar
      </button>
    </div> : <>
      {reservas.length ? <>
        <div role="region" aria-label="Tabla de reservas con desplazamiento horizontal" tabIndex={0}
          className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400">
          <table aria-label="Historial de reservas" className="w-full min-w-[480px] table-fixed text-left text-sm">
            <colgroup><col className="w-[27%]" /><col className="w-[30%]" /><col className="w-[22%]" /><col className="w-[21%]" /></colgroup>
            <thead className="border-b border-neutral-200 text-neutral-600 dark:border-white/15 dark:text-neutral-400">
              <tr>{["Fecha", "Hora", "Estado", "Acciones"].map((titulo) =>
                <th key={titulo} scope="col" className="px-3 py-4 font-medium first:pl-0">{titulo}</th>)}</tr>
            </thead>
            <tbody>
              {reservas.map((reserva) => <tr key={reserva.id} className="border-b border-neutral-200 dark:border-white/15">
                <td className="py-5 pr-3 whitespace-nowrap">{fechaTabla(reserva.fecha)}</td>
                <td className="px-3 py-5 whitespace-nowrap tabular-nums">{reserva.hora_inicio}–{reserva.hora_fin}</td>
                <td className="px-3 py-5"><EstadoReserva estado={reserva.estado} /></td>
                <td className="py-5 pl-3">
                  <Link to={`/cliente/historial/${reserva.id}${paginacion.pagina > 1 ? `?pagina=${paginacion.pagina}` : ""}`}
                    aria-label={`Ver detalle de la reserva del ${fechaReserva(reserva.fecha)} a las ${reserva.hora_inicio}`}
                    className="font-medium text-blue-700 underline underline-offset-4 dark:text-blue-400">
                    Ver detalle
                  </Link>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
          <p aria-live="polite" className="text-neutral-600 dark:text-neutral-400">
            {`Mostrando ${(paginacion.pagina - 1) * paginacion.porPagina + 1}–${Math.min(paginacion.pagina * paginacion.porPagina, paginacion.total)} de ${paginacion.total} reservas`}
          </p>
          <nav aria-label="Paginación de reservas" className="flex flex-wrap items-center gap-3">
            {paginacion.pagina > 1 ? <Link to={urlHistorial(paginacion.pagina - 1)} className={clasePagina}>Anterior</Link>
              : <span aria-disabled="true" className={`${clasePagina} opacity-40`}>Anterior</span>}
            <span>Página {paginacion.pagina} de {paginacion.totalPaginas}</span>
            {paginacion.pagina < paginacion.totalPaginas ? <Link to={urlHistorial(paginacion.pagina + 1)} className={clasePagina}>Siguiente</Link>
              : <span aria-disabled="true" className={`${clasePagina} opacity-40`}>Siguiente</span>}
          </nav>
        </div>
      </> : <div className="border-y border-neutral-200 py-10 dark:border-white/10">
        <p className="text-neutral-600 dark:text-neutral-400">Todavía no hiciste ninguna reserva.</p>
        <Link to="/cliente/reservar" className="mt-5 inline-flex rounded-full bg-blue-700 px-6 py-3 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500">
          Reservar turno
        </Link>
      </div>}
    </>}
  </PaginaCliente>;
}
