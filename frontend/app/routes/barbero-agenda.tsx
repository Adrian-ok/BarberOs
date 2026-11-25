import { DateTime } from "luxon";
import { data, Link, replace } from "react-router";
import type { Route } from "./+types/barbero-agenda";
import { api, errorApi, type AgendaBarbero } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaBarbero } from "../components/pagina-barbero";
import { CalendarioAgenda } from "../components/calendario-agenda";

export function meta() { return [{ title: "Mi agenda — BarberOs" }]; }
const url = (fecha: string, vista: AgendaBarbero["vista"]) => `/barbero/agenda?fecha=${fecha}&vista=${vista}`;

export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "barbero");
  const filtros = new URL(request.url).searchParams;
  const response = await api(request, `/barbero/agenda?${filtros}`);
  const headers = { "Cache-Control": "no-store" };
  if (!response.ok) return data({ agenda: null, error: (await errorApi(response)).message }, { status: response.status, headers });
  const agenda = await response.json() as AgendaBarbero;
  if (!filtros.has("fecha") || !filtros.has("vista")) throw replace(url(agenda.fecha, agenda.vista), { headers });
  return data({ agenda, error: null }, { headers });
}

const boton = "inline-flex min-h-10 items-center justify-center rounded-lg border border-neutral-300 px-3 text-sm font-medium dark:border-white/20";
function Contenido({ agenda }: { agenda: AgendaBarbero }) {
  const fecha = DateTime.fromISO(agenda.fecha).setLocale("es-AR");
  const desde = DateTime.fromISO(agenda.desde).setLocale("es-AR");
  const periodo = agenda.vista === "dia" ? fecha.toFormat("cccc d 'de' LLLL, yyyy")
    : `${desde.toFormat("d MMM")} – ${desde.plus({ days: 6 }).toFormat("d MMM yyyy")}`;
  const { turnos, vista } = agenda;
  return <>
    <dl className="mb-5 grid grid-cols-3 gap-2">
      {([["Reservas", turnos.length], ["Atendidas", turnos.filter(t => t.estado === "atendida").length],
        ["Pendientes", turnos.filter(t => t.estado === "confirmada").length]] as const).map(([nombre, valor]) =>
        <div key={nombre} className="rounded-lg bg-neutral-100 px-3 py-3 dark:bg-white/5">
          <dt className="text-xs text-neutral-600 sm:text-sm dark:text-neutral-300">{nombre}</dt>
          <dd className={`mt-1 text-xl font-semibold tabular-nums ${nombre === "Atendidas" ? "text-emerald-700 dark:text-emerald-400" : ""}`}>{valor}</dd>
        </div>)}
    </dl>
    <nav aria-label="Controles de la agenda" className="mb-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-4 dark:border-white/15">
      <div className="flex items-center gap-2">
        <Link aria-label="Período anterior" className={boton} to={url(fecha.minus({ days: agenda.dias }).toISODate()!, vista)}>‹</Link>
        <h2 className="text-sm font-semibold first-letter:uppercase sm:text-base">{periodo}</h2>
        <Link aria-label="Período siguiente" className={boton} to={url(fecha.plus({ days: agenda.dias }).toISODate()!, vista)}>›</Link>
      </div>
      <div className="flex items-center gap-1">
        <Link className={boton} to={`/barbero/agenda?vista=${vista}`}>Hoy</Link>
        {(["dia", "semana"] as const).map((v) => <Link key={v} to={url(agenda.fecha, v)}
          aria-current={vista === v ? "page" : undefined}
          className={`${boton} ${vista === v ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900" : ""}`}>
          {v === "dia" ? "Día" : "Semana"}
        </Link>)}
      </div>
    </nav>
    <CalendarioAgenda agenda={agenda} />
  </>;
}

export default function Agenda({ loaderData }: Route.ComponentProps) {
  return <PaginaBarbero titulo="Mi agenda">
    {loaderData.agenda ? <Contenido agenda={loaderData.agenda} /> :
      <div role="alert"><p>{loaderData.error}</p><Link to="/barbero/agenda" className="underline">Volver a la agenda de hoy</Link></div>}
  </PaginaBarbero>;
}
