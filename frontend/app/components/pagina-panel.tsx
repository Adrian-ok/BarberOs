import type { ReactNode } from "react";
import { Link, NavLink } from "react-router";
import type { FechasPanel } from "../lib/api.server";
import { BotonTema } from "./boton-tema";

export interface EnlacePanel {
  to: string;
  label: string;
  end?: boolean;
}

const periodos = [
  { valor: "hoy", etiqueta: "Día" },
  { valor: "semana", etiqueta: "Semana" },
  { valor: "mes", etiqueta: "Mes" },
] as const;

interface FiltrosPanel {
  periodo: typeof periodos[number]["valor"];
  fecha: string | null;
}

export function filtrosDelPanel(request: Request): FiltrosPanel {
  const params = new URL(request.url).searchParams;
  const periodo = periodos.find(({ valor }) => valor === params.get("periodo"))?.valor ?? "hoy";
  return { periodo, fecha: params.get("fecha") };
}

export function urlPanel(ruta: string, { periodo, fecha }: FiltrosPanel) {
  const params = new URLSearchParams();
  if (periodo !== "hoy") params.set("periodo", periodo);
  if (fecha !== null) params.set("fecha", fecha);
  const consulta = params.toString();
  return consulta ? `${ruta}?${consulta}` : ruta;
}

const botonFecha = "inline-flex min-h-11 items-center rounded-md border border-neutral-200 px-3 text-sm font-medium dark:border-white/15";

export function SelectorPeriodo({ ruta, filtros, fechas }: {
  ruta: string; filtros: FiltrosPanel; fechas: FechasPanel | null;
}) {
  const { periodo, fecha } = filtros;
  return <div className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
    <div>
      <nav aria-label="Período del resumen" className="inline-flex max-w-full flex-wrap gap-1 rounded-lg border border-neutral-200 p-1 dark:border-white/15">
        {periodos.map(({ valor, etiqueta }) => <Link key={valor} preventScrollReset
          to={urlPanel(ruta, { periodo: valor, fecha })}
          aria-current={valor === periodo ? "true" : undefined}
          className={`inline-flex min-h-11 items-center rounded-md px-2.5 text-sm font-medium sm:px-4 ${
            valor === periodo ? "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200"
              : "hover:bg-neutral-100 dark:hover:bg-white/10"}`}>
          {etiqueta}
        </Link>)}
      </nav>
      {fechas && <RangoPanel desde={fechas.desde} hasta={fechas.hasta} />}
    </div>
    {(fechas || fecha !== null) && <nav aria-label="Navegación por fechas" className="flex flex-wrap items-center gap-2">
      {fechas && <>
        <EnlaceFecha etiqueta="Anterior" destino={fechas.anterior ? urlPanel(ruta, { periodo, fecha: fechas.anterior }) : null} />
        <EnlaceFecha etiqueta="Siguiente" destino={fechas.siguiente ? urlPanel(ruta, { periodo, fecha: fechas.siguiente }) : null} />
      </>}
      {fecha !== null && <Link to={urlPanel(ruta, { periodo, fecha: null })} preventScrollReset
        className="inline-flex min-h-11 items-center text-sm font-medium text-blue-700 underline underline-offset-4 dark:text-blue-400">
        Volver al período actual
      </Link>}
    </nav>}
  </div>;
}

function EnlaceFecha({ etiqueta, destino }: { etiqueta: string; destino: string | null }) {
  return destino ? <Link to={destino} preventScrollReset
    className={`${botonFecha} hover:bg-neutral-100 dark:hover:bg-white/10`}>{etiqueta}</Link>
    : <button type="button" disabled className={`${botonFecha} text-neutral-500 dark:text-neutral-400`}>{etiqueta}</button>;
}

function RangoPanel({ desde, hasta }: { desde: string; hasta: string }) {
  const fechaCorta = (fecha: string) => fecha.split("-").reverse().join("/");
  return <p className="mt-2 text-sm tabular-nums text-neutral-600 dark:text-neutral-400" aria-live="polite" aria-atomic="true">
    <time dateTime={desde}>{fechaCorta(desde)}</time>
    {hasta !== desde && <> al <time dateTime={hasta}>{fechaCorta(hasta)}</time></>}
    {" · Buenos Aires"}
  </p>;
}

export function PaginaPanel({ titulo, descripcion, ariaMenu, menu, children }: {
  titulo: string; descripcion?: string; ariaMenu: string; menu: EnlacePanel[]; children: ReactNode;
}) {
  return <div className="min-h-screen bg-white text-neutral-900 dark:bg-gray-950 dark:text-stone-100">
    <div className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
      <header className="pt-8 sm:pt-12">
        <Link to="/" className="text-lg font-semibold tracking-tight">BarberOs</Link>
        <div className="mt-8 flex items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{titulo}</h1>
          <BotonTema />
        </div>
        <nav aria-label={ariaMenu} className="mt-7 flex flex-wrap gap-x-6 border-b border-neutral-200 text-sm dark:border-white/15">
          {menu.map((enlace) => <NavLink key={enlace.to} to={enlace.to} end={enlace.end} className={({ isActive }) =>
            `border-b-2 px-1 py-3 font-medium ${isActive ? "border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400" : "border-transparent text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"}`}>
            {enlace.label}
          </NavLink>)}
        </nav>
      </header>
      <main className="pt-8">
        {descripcion ? <p className="mb-8 max-w-2xl text-neutral-600 dark:text-neutral-400">{descripcion}</p> : null}
        {children}
      </main>
    </div>
  </div>;
}
