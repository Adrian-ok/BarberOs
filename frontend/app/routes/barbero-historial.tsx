import { data, Form, Link, replace, useNavigation, useRevalidator } from "react-router";
import type { Route } from "./+types/barbero-historial";
import {
  api, apiHistorial, errorApi, filtrosHistorialAtenciones, type AtencionHistorial, type DetalleAtencionHistorial,
  type ErrorApi, type ListadoAtenciones,
} from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaBarbero } from "../components/pagina-barbero";
import { botonPrincipal, Campo, enlaceAuth } from "../components/pagina-auth";
import { precioReserva, ResumenReserva } from "../components/flujo-reserva";

type Filtros = ReturnType<typeof filtrosHistorialAtenciones>;
const vacio: ListadoAtenciones = {
  atenciones: [], paginacion: { pagina: 1, porPagina: 10, total: 0, totalPaginas: 1 },
};
const origenes = { con_reserva: "Con reserva", ocasional: "Ocasional" };
const mediosPago = { efectivo: "Efectivo", transferencia: "Transferencia", tarjeta: "Tarjeta" };
const textoSuave = "text-neutral-600 dark:text-neutral-400";
const botonSecundario = "inline-flex min-h-11 items-center justify-center rounded-full border border-neutral-300 px-4 text-sm font-medium dark:border-white/20";
const fechaCorta = (fecha: string) => `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}/${fecha.slice(0, 4)}`;
const hora = (fecha: string) => fecha.slice(11, 16);

export function meta({ params }: Route.MetaArgs) {
  return [{ title: `${params.id ? "Detalle de atención" : "Historial de atenciones"} — BarberOs` }];
}
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });

function urlHistorial(ruta: string, filtros: Filtros, pagina: string | number = 1, segmento?: string) {
  const params = new URLSearchParams();
  for (const [campo, valor] of Object.entries(filtros)) {
    if (valor) params.set(campo, valor);
  }
  if (String(pagina) !== "1") params.set("pagina", String(pagina));
  return `${ruta}${segmento ? `/${encodeURIComponent(segmento)}` : ""}${params.size ? `?${params}` : ""}`;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requerirRol(request, params.barberoId ? "administrador" : "barbero");
  const baseApi = apiHistorial(params.barberoId);
  const ruta = params.barberoId ? `/admin/historial/${params.barberoId}` : "/barbero/historial";
  const consulta = new URL(request.url).searchParams;
  const filtros = filtrosHistorialAtenciones(consulta);
  const pagina = consulta.get("pagina") ?? "1";
  if (params.id) {
    const volver = urlHistorial(ruta, filtros, pagina);
    const response = await api(request, `${baseApi}/${encodeURIComponent(params.id)}`);
    if (!response.ok) {
      return data({ vista: "detalle" as const, atencion: null, error: await errorApi(response), volver }, { status: response.status });
    }
    const { atencion } = await response.json() as { atencion: DetalleAtencionHistorial };
    return data({ vista: "detalle" as const, atencion, error: null, volver });
  }
  const response = await api(request, `${baseApi}?${new URLSearchParams({ ...filtros, pagina })}`);
  if (!response.ok) {
    return data({ vista: "lista" as const, ruta, ...vacio, filtros, error: await errorApi(response) }, { status: response.status });
  }
  const listado = await response.json() as ListadoAtenciones;
  if (Number(pagina) !== listado.paginacion.pagina) throw replace(urlHistorial(ruta, filtros, listado.paginacion.pagina));
  return data({ vista: "lista" as const, ruta, ...listado, filtros, error: null });
}

export default function HistorialBarbero({ loaderData, params }: Route.ComponentProps) {
  const admin = Boolean(params.barberoId);
  const contenido = loaderData.vista === "detalle"
    ? <Detalle atencion={loaderData.atencion} volver={loaderData.volver} error={loaderData.error} />
    : <Listado {...loaderData} admin={admin} />;
  return admin ? contenido : <PaginaBarbero titulo={params.id ? "Detalle de atención" : "Historial de atenciones"}>{contenido}</PaginaBarbero>;
}

function Listado({ ruta, admin, atenciones, paginacion, filtros, error }: ListadoAtenciones & {
  ruta: string; admin: boolean; filtros: Filtros; error: ErrorApi["error"] | null;
}) {
  const cargando = useNavigation().state !== "idle";
  const revalidator = useRevalidator();
  const { pagina, porPagina, total, totalPaginas } = paginacion;
  const hayFiltros = Object.values(filtros).some(Boolean);
  return <>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <p className={textoSuave}>{admin ? "Servicios realizados y cobros del barbero seleccionado." : "Consultá tus servicios realizados y sus cobros."} Horarios de Buenos Aires.</p>
      {!error ? <a className={`${botonSecundario} text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950`}
        href={urlHistorial(ruta, filtros, 1, "exportar")}>Exportar a Excel</a> : null}
    </div>
    <Form key={`${ruta}:${JSON.stringify(filtros)}`} method="get" action={ruta} role="search" aria-label="Filtrar atenciones"
      className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[9rem_9rem_minmax(9rem,1fr)_10rem_auto] lg:items-start">
      <Campo label="Desde" name="desde" type="date" defaultValue={filtros.desde} error={error?.campos?.desde} />
      <Campo label="Hasta" name="hasta" type="date" defaultValue={filtros.hasta} error={error?.campos?.hasta} />
      <Campo label="Cliente" name="cliente" type="search" defaultValue={filtros.cliente} maxLength={120}
        placeholder="Nombre del cliente" error={error?.campos?.cliente} />
      <div>
        <label htmlFor="origen" className="mb-2 block text-sm font-medium">Origen</label>
        <select id="origen" name="origen" defaultValue={filtros.origen} aria-invalid={Boolean(error?.campos?.origen)}
          aria-describedby={error?.campos?.origen ? "origen-error" : undefined}
          className="min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base focus-visible:outline-2 focus-visible:outline-blue-700 dark:border-white/20 dark:bg-gray-950 dark:focus-visible:outline-blue-400">
          <option value="">Todas</option>
          <option value="con_reserva">Con reserva</option>
          <option value="ocasional">Ocasionales</option>
        </select>
        {error?.campos?.origen ? <p id="origen-error" className="mt-2 text-sm text-red-700 dark:text-red-400">{error.campos.origen}</p> : null}
      </div>
      <div className="flex items-center gap-4 self-start lg:mt-7">
        <button disabled={cargando} className={`${botonPrincipal} !w-auto`}>Filtrar</button>
        <Link to={ruta} className={`py-3 text-sm ${enlaceAuth}`}
          onClick={(event) => event.currentTarget.closest("form")?.reset()}>Limpiar</Link>
      </div>
    </Form>
    {error ? <div role="alert" className="rounded-xl border border-red-200 p-5 dark:border-red-400/30">
      <p>{error.campos?.pagina ?? error.message}</p>
      {!error.campos ? <button onClick={() => revalidator.revalidate()} disabled={revalidator.state !== "idle"}
        className={`mt-3 text-sm ${enlaceAuth}`}>Reintentar</button> : null}
    </div> : total > 0 ? <>
      <p className={`mb-2 text-xs sm:hidden ${textoSuave}`}>Deslizá la tabla para ver más columnas.</p>
      <TablaAtenciones ruta={ruta} atenciones={atenciones} filtros={filtros} pagina={pagina} cargando={cargando} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
        <p aria-live="polite" className={textoSuave}>
          Mostrando {(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de {total} atenciones
        </p>
        <nav aria-label="Paginación de atenciones" className="flex flex-wrap items-center gap-3">
          {pagina > 1 ? <Link to={urlHistorial(ruta, filtros, pagina - 1)} className={botonSecundario}>Anterior</Link>
            : <span aria-disabled="true" className={`${botonSecundario} opacity-40`}>Anterior</span>}
          <span>Página {pagina} de {totalPaginas}</span>
          {pagina < totalPaginas ? <Link to={urlHistorial(ruta, filtros, pagina + 1)} className={botonSecundario}>Siguiente</Link>
            : <span aria-disabled="true" className={`${botonSecundario} opacity-40`}>Siguiente</span>}
        </nav>
      </div>
    </> : <p role="status" className={`border-y border-neutral-200 py-10 dark:border-white/15 ${textoSuave}`}>
      {hayFiltros ? "No hay atenciones que coincidan con los filtros." : admin ? "Este barbero todavía no tiene atenciones registradas." : "Todavía no tenés atenciones registradas."}
    </p>}
  </>;
}

function TablaAtenciones({ ruta, atenciones, filtros, pagina, cargando }: {
  ruta: string; atenciones: AtencionHistorial[]; filtros: Filtros; pagina: number; cargando: boolean;
}) {
  const columnas = ["Fecha y hora", "Cliente", "Servicio realizado", "Origen", "Importe cobrado", "Medio de pago", "Acciones"];
  return <div role="region" aria-label="Tabla de atenciones con desplazamiento horizontal" tabIndex={0} aria-busy={cargando}
    className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400">
    <table aria-label="Historial de atenciones" className="w-full min-w-[840px] text-left text-sm">
      <thead className={`border-y border-neutral-200 dark:border-white/15 ${textoSuave}`}>
        <tr>{columnas.map((titulo, indice) => <th key={titulo} scope="col"
          aria-sort={indice === 0 ? "descending" : undefined}
          className={`px-3 py-4 font-medium first:pl-0 last:pr-0 ${indice === 4 ? "text-right" : ""}`}>{titulo}</th>)}</tr>
      </thead>
      <tbody>{atenciones.map((atencion) => <tr key={atencion.id} className="border-b border-neutral-200 dark:border-white/15">
        <td className="px-3 py-4 pl-0 whitespace-nowrap tabular-nums">
          <time dateTime={atencion.fecha} className="font-medium">{fechaCorta(atencion.fecha)}
            <span className={`block text-xs font-normal ${textoSuave}`}>{hora(atencion.fecha)}</span>
          </time>
        </td>
        <td className="min-w-32 px-3 py-4 break-words">{atencion.cliente}</td>
        <td className="min-w-32 px-3 py-4 break-words">{atencion.servicio}</td>
        <td className="px-3 py-4 whitespace-nowrap">{origenes[atencion.origen]}</td>
        <td className="px-3 py-4 text-right whitespace-nowrap tabular-nums">{atencion.importe === null ? "—" : precioReserva(atencion.importe)}</td>
        <td className="px-3 py-4">{atencion.medio_pago === null ? "—" : mediosPago[atencion.medio_pago]}</td>
        <td className="py-4 pl-3 whitespace-nowrap">
          <Link to={urlHistorial(ruta, filtros, pagina, atencion.id)} className={enlaceAuth}
            aria-label={`Ver detalle de la atención de ${atencion.cliente} del ${fechaCorta(atencion.fecha)} a las ${hora(atencion.fecha)}`}>
            Ver detalle
          </Link>
        </td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function Detalle({ atencion, volver, error }: {
  atencion: DetalleAtencionHistorial | null; volver: string; error: ErrorApi["error"] | null;
}) {
  const turno = atencion?.reserva_inicio && atencion.reserva_fin ? {
    etiqueta: "Horario del turno",
    valor: `${fechaCorta(atencion.reserva_inicio)} a las ${hora(atencion.reserva_inicio)} – ${
      atencion.reserva_inicio.slice(0, 10) === atencion.reserva_fin.slice(0, 10)
        ? hora(atencion.reserva_fin) : `${fechaCorta(atencion.reserva_fin)} a las ${hora(atencion.reserva_fin)}`}`,
  } : null;
  return <>
    <Link to={volver} className={`inline-flex pb-4 text-sm ${enlaceAuth}`}>Volver al historial</Link>
    {atencion ? <div className="mt-2 max-w-xl">
      <ResumenReserva filas={[
        { etiqueta: "Fecha y hora de atención", valor: `${fechaCorta(atencion.fecha)} a las ${hora(atencion.fecha)} (Buenos Aires)` },
        { etiqueta: "Cliente", valor: atencion.cliente },
        { etiqueta: "Servicio realizado", valor: atencion.servicio },
        { etiqueta: "Origen", valor: origenes[atencion.origen] },
        ...(turno ? [turno] : []),
        { etiqueta: "Importe cobrado", valor: atencion.importe === null ? "—" : precioReserva(atencion.importe) },
        { etiqueta: "Medio de pago", valor: atencion.medio_pago === null ? "—" : mediosPago[atencion.medio_pago] },
      ]} />
    </div> : <p role="alert" className="mt-4">{error?.message ?? "La atención no está disponible."}</p>}
  </>;
}
