import { data, Link, useRevalidator } from "react-router";
import type { Route } from "./+types/barbero";
import { api, errorApi, type PanelBarbero } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaBarbero } from "../components/pagina-barbero";
import { fechaReserva, precioReserva } from "../components/flujo-reserva";
import { enlaceAuth } from "../components/pagina-auth";

const periodos = [
  { valor: "hoy", etiqueta: "Hoy" },
  { valor: "semana", etiqueta: "Esta semana" },
  { valor: "mes", etiqueta: "Este mes" },
] as const;
const textoSuave = "text-neutral-600 dark:text-neutral-400";
const borde = "border-neutral-200 dark:border-white/15";
const enlace = `inline-flex min-h-11 items-center text-sm ${enlaceAuth}`;
const fechaCorta = (fecha: string) => `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}/${fecha.slice(0, 4)}`;

export function meta() { return [{ title: "Panel del barbero — BarberOs" }]; }
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });

export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "barbero");
  const valor = new URL(request.url).searchParams.get("periodo");
  const periodo = periodos.find((opcion) => opcion.valor === valor)?.valor ?? "hoy";
  const response = await api(request, `/barbero/panel?periodo=${periodo}`);
  if (!response.ok) {
    return data({ periodo, panel: null, error: (await errorApi(response)).message }, { status: response.status });
  }
  return { periodo, panel: await response.json() as PanelBarbero, error: null };
}

export default function Barbero({ loaderData }: Route.ComponentProps) {
  const { panel, periodo, error } = loaderData;
  const revalidator = useRevalidator();
  return <PaginaBarbero titulo="Panel del barbero">
    {panel ? <TurnoDestacado turno={panel.turno} /> : null}
    <section aria-labelledby="resumen-actividad" className="mt-8 first:mt-0">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="resumen-actividad" className="text-xl font-semibold tracking-tight">Resumen de actividad</h2>
          <p className={`mt-1 text-sm ${textoSuave}`} aria-live="polite" aria-atomic="true">
            {panel ? <><time dateTime={panel.desde}>{fechaCorta(panel.desde)}</time>
              {panel.hasta !== panel.desde ? <> al <time dateTime={panel.hasta}>{fechaCorta(panel.hasta)}</time></> : null}
              {" · Buenos Aires"}</> : null}
          </p>
        </div>
        <nav aria-label="Período del resumen" className={`flex max-w-full flex-wrap gap-1 rounded-lg border p-1 ${borde}`}>
          {periodos.map(({ valor, etiqueta }) => <Link key={valor} preventScrollReset
            to={valor === "hoy" ? "/barbero" : `/barbero?periodo=${valor}`}
            aria-current={valor === periodo ? "true" : undefined}
            className={`inline-flex min-h-11 items-center rounded-md px-2.5 text-sm font-medium sm:px-4 ${
              valor === periodo ? "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200"
                : "hover:bg-neutral-100 dark:hover:bg-white/10"}`}>
            {etiqueta}
          </Link>)}
        </nav>
      </div>
      {panel ? <ResumenActividad panel={panel} /> : <div className={`mt-5 rounded-lg border p-4 ${borde}`}>
        <p role="alert">{error}</p>
        <button type="button" className={enlace} disabled={revalidator.state !== "idle"}
          onClick={() => revalidator.revalidate()}>Reintentar</button>
      </div>}
    </section>
  </PaginaBarbero>;
}

function TurnoDestacado({ turno }: { turno: PanelBarbero["turno"] }) {
  const filtrosAgenda = turno ? `?${new URLSearchParams({ fecha: turno.fecha, vista: "dia" })}` : "";
  return <section aria-labelledby="turno-destacado"
    className={`grid gap-4 rounded-lg border border-l-4 p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center
      ${borde} border-l-blue-700 bg-blue-50/60 dark:border-l-blue-400 dark:bg-blue-950/30`}>
    <div className="min-w-0">
      <h2 id="turno-destacado" className="text-sm font-semibold text-blue-800 dark:text-blue-300">
        {turno?.enCurso ? "Turno en curso" : "Próximo turno"}
      </h2>
      {turno ? <>
        <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
          <time dateTime={`${turno.fecha}T${turno.inicio}`}>{turno.inicio}</time>
          {" a "}
          <time dateTime={`${turno.fecha}T${turno.fin}`}>{turno.fin}</time>
        </p>
        <p className={`mt-1 text-sm first-letter:uppercase ${textoSuave}`}>{fechaReserva(turno.fecha)}</p>
        <p className="mt-3 font-semibold wrap-anywhere">{turno.cliente}</p>
        <p className={`text-sm wrap-anywhere ${textoSuave}`}>{turno.servicio}</p>
      </> : <p className="mt-2 font-medium">No tenés próximos turnos confirmados.</p>}
    </div>
    <div className="flex flex-wrap items-center gap-x-5">
      {turno ? <Link className={enlace}
        to={`/barbero/reservas/${encodeURIComponent(turno.id)}${filtrosAgenda}`}>Ver reserva</Link> : null}
      <Link className={enlace} to={`/barbero/agenda${filtrosAgenda}`}>Ver agenda</Link>
    </div>
  </section>;
}

function ResumenActividad({ panel }: { panel: PanelBarbero }) {
  const { atenciones, cobros, ausencias, cancelaciones } = panel;
  const sinActividad = atenciones.total === 0 && ausencias === 0 && cancelaciones === 0;
  return <>
    {sinActividad ? <p className={`mt-4 text-sm ${textoSuave}`}>No hay actividad registrada en este período.</p> : null}
    <div className={`mt-5 grid overflow-hidden rounded-lg border ${borde} sm:grid-cols-2`}>
      <section className={`border-b p-4 sm:border-r sm:p-6 ${borde}`}>
        <h3 className={`text-sm font-semibold ${textoSuave}`}>Atenciones realizadas</h3>
        <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{atenciones.total}</p>
        <Desglose filas={[
          { etiqueta: "Con reserva", valor: atenciones.conReserva },
          { etiqueta: "Sin reserva", valor: atenciones.sinReserva },
        ]} />
      </section>
      <section className={`border-b p-4 sm:p-6 ${borde}`}>
        <h3 className={`text-sm font-semibold ${textoSuave}`}>Importe cobrado (ARS)</h3>
        <p className="mt-2 text-3xl font-semibold tracking-tight break-words tabular-nums">{precioReserva(cobros.total)}</p>
        <Desglose filas={[
          { etiqueta: "Efectivo", valor: precioReserva(cobros.efectivo) },
          { etiqueta: "Transferencia", valor: precioReserva(cobros.transferencia) },
          { etiqueta: "Tarjeta", valor: precioReserva(cobros.tarjeta) },
        ]} />
      </section>
      <dl className="grid gap-3 bg-neutral-50 px-4 py-3 text-sm sm:col-span-2 sm:grid-cols-2 sm:gap-8 sm:px-6 dark:bg-white/5">
        <div className="flex items-center justify-between gap-3">
          <dt className={textoSuave}>Ausencias</dt>
          <dd className="font-semibold tabular-nums">{ausencias}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className={textoSuave}>Cancelaciones</dt>
          <dd className="font-semibold tabular-nums">{cancelaciones}</dd>
        </div>
      </dl>
    </div>
    <Link className={`${enlace} mt-2`}
      to={`/barbero/historial?${new URLSearchParams({ desde: panel.desde, hasta: panel.hasta })}`}>Ver historial</Link>
  </>;
}

function Desglose({ filas }: { filas: { etiqueta: string; valor: string | number }[] }) {
  return <dl className={`mt-4 space-y-2 border-t pt-3 text-sm ${borde}`}>
    {filas.map(({ etiqueta, valor }) => <div className="flex justify-between gap-3" key={etiqueta}>
      <dt className={textoSuave}>{etiqueta}</dt>
      <dd className="text-right font-medium wrap-anywhere tabular-nums">{valor}</dd>
    </div>)}
  </dl>;
}
