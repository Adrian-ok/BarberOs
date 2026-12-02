import { data, useRevalidator } from "react-router";
import type { Route } from "./+types/admin";
import { requerirRol } from "../lib/sesion.server";
import { PaginaAdmin } from "../components/pagina-admin";
import { periodoDelPanel, RangoPanel, SelectorPeriodo } from "../components/pagina-panel";
import { api, errorApi, type PanelAdmin } from "../lib/api.server";
import { precioReserva } from "../components/flujo-reserva";

const borde = "border-neutral-200 dark:border-white/15";
const suave = "text-neutral-600 dark:text-neutral-400";
const seccion = `min-w-0 border-t pt-5 ${borde}`;
const subtitulo = "mb-5 text-lg font-semibold tracking-tight";

export function meta() { return [{ title: "Administración — BarberOs" }]; }
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });
export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "administrador");
  const periodo = periodoDelPanel(request);
  const respuesta = await api(request, `/barberos/panel?periodo=${periodo}`);
  if (!respuesta.ok) {
    return data({ periodo, panel: null, error: (await errorApi(respuesta)).message }, { status: respuesta.status });
  }
  return { periodo, panel: await respuesta.json() as PanelAdmin, error: null };
}

export default function Admin({ loaderData }: Route.ComponentProps) {
  const { periodo, panel, error } = loaderData;
  const revalidator = useRevalidator();
  return <PaginaAdmin titulo="Panel de administración">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <h2 className="text-xl font-semibold tracking-tight">Resumen general de la barbería</h2>
      <SelectorPeriodo ruta="/admin" periodo={periodo} />
    </div>
    {panel ? <>
      <RangoPanel desde={panel.desde} hasta={panel.hasta} />
      <Indicadores panel={panel} />
      <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <IngresosPorBarbero filas={panel.porBarbero} />
        <EstadoReservas reservas={panel.reservas} />
        <MediosPago cobros={panel.cobros} />
        <section className={seccion}>
          <h3 className={subtitulo}>Modalidad de atención</h3>
          <dl className="grid grid-cols-2 gap-4">
            {[["Con reserva", panel.atenciones.conReserva], ["Sin turno", panel.atenciones.sinReserva]].map(([etiqueta, valor]) =>
              <div key={etiqueta}><dt className={`text-sm ${suave}`}>{etiqueta}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{valor}</dd></div>)}
          </dl>
        </section>
      </div>
    </> : <div className={`mt-5 rounded-lg border p-4 ${borde}`}>
      <p role="alert">{error}</p>
      <button type="button" className="mt-2 min-h-11 font-medium text-blue-700 underline dark:text-blue-400"
        disabled={revalidator.state !== "idle"} onClick={() => revalidator.revalidate()}>Reintentar</button>
    </div>}
  </PaginaAdmin>;
}

function Indicadores({ panel }: { panel: PanelAdmin }) {
  const { atendida, confirmada, ausente } = panel.reservas;
  const tarjetas = [
    { etiqueta: "Ingresos totales (ARS)", valor: precioReserva(panel.cobros.total), icono: "M3 6h17v13H3z M15 10h6v5h-6z M3 6l13-3v3" },
    { etiqueta: "Reservas no canceladas", valor: atendida + confirmada + ausente, icono: "M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4" },
    { etiqueta: "Atenciones realizadas", valor: panel.atenciones.total, icono: "M4 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M4 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M10 9l10 10 M10 15L20 5" },
    { etiqueta: "Barberos habilitados hoy", valor: panel.barberosHabilitados, icono: "M5 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M2 20v-2a6 6 0 0 1 12 0v2 M15 5a3 3 0 0 1 0 6 M16 14a6 6 0 0 1 6 6" },
  ];
  return <dl className="mt-5 grid gap-3 min-[310px]:grid-cols-2 lg:grid-cols-4">
    {tarjetas.map(({ etiqueta, valor, icono }) => <div key={etiqueta}
      className={`flex min-w-0 flex-col justify-between gap-4 rounded-xl border p-3 sm:p-5 ${borde}`}>
      <dt className="flex items-start justify-between gap-1.5 text-sm font-medium">
        {etiqueta}
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" className={`mt-0.5 size-4 shrink-0 ${suave}`}><path d={icono} /></svg>
      </dt>
      <dd className="text-xl font-semibold tracking-tight wrap-anywhere tabular-nums sm:text-2xl">{valor}</dd>
    </div>)}
  </dl>;
}

function IngresosPorBarbero({ filas }: { filas: PanelAdmin["porBarbero"] }) {
  const maximo = Number(filas[0]?.importe ?? 0);
  return <section className={seccion}>
    <h3 className={subtitulo}>Ingresos por barbero</h3>
    {filas.length === 0 ? <p className={`text-sm ${suave}`}>No hay atenciones registradas en este período.</p> :
      <ul className="space-y-4">{filas.map(({ id, nombre, atenciones, importe }) =>
        <li key={id}>
          <div className="flex flex-wrap justify-between gap-x-2 text-sm font-medium">
            <span className="wrap-anywhere">{nombre}</span><span className="tabular-nums">{precioReserva(importe)}</span>
          </div>
          <div aria-hidden="true" className="my-1.5 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10">
            <div className="h-full rounded-full bg-blue-600 dark:bg-blue-400"
              style={{ width: `${maximo ? Number(importe) / maximo * 100 : 0}%` }} />
          </div>
          <p className={`text-xs ${suave}`}>{atenciones === 1 ? "1 atención realizada" : `${atenciones} atenciones realizadas`}</p>
        </li>)}</ul>}
  </section>;
}

type FilaGrafico = { etiqueta: string; valor: number | string; color: string };

function Leyenda({ filas }: { filas: FilaGrafico[] }) {
  return <dl className="min-w-0 flex-1 space-y-2 text-sm">
    {filas.map(({ etiqueta, valor, color }) => <div key={etiqueta} className="flex flex-wrap items-baseline justify-between gap-x-2">
      <dt className="flex items-center gap-2"><span aria-hidden="true" className={`size-2 rounded-full ${color}`} />{etiqueta}</dt>
      <dd className="font-medium tabular-nums">{typeof valor === "string" ? precioReserva(valor) : valor}</dd>
    </div>)}
  </dl>;
}

function EstadoReservas({ reservas }: { reservas: PanelAdmin["reservas"] }) {
  const filas = [
    { etiqueta: "Atendidas", valor: reservas.atendida, color: "bg-green-600", trazo: "text-green-600" },
    { etiqueta: "Confirmadas", valor: reservas.confirmada, color: "bg-blue-500", trazo: "text-blue-500" },
    { etiqueta: "Ausentes", valor: reservas.ausente, color: "bg-amber-500", trazo: "text-amber-500" },
    { etiqueta: "Canceladas", valor: reservas.cancelada, color: "bg-red-600", trazo: "text-red-600" },
  ];
  const total = filas.reduce((suma, fila) => suma + fila.valor, 0);
  return <section className={seccion}>
    <h3 className={subtitulo}>Estado de las reservas</h3>
    <div className="flex flex-wrap items-center gap-4 sm:gap-6">
      <div className="relative grid size-24 shrink-0 place-items-center">
        <svg viewBox="0 0 40 40" aria-hidden="true" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="5">
          <circle cx="20" cy="20" r="17" stroke="currentColor" className="text-neutral-100 dark:text-white/10" />
          {filas.map((fila, i) => {
            if (!fila.valor) return null;
            const porcentaje = fila.valor / total * 100;
            const anteriores = filas.slice(0, i).reduce((suma, f) => suma + f.valor, 0);
            return <circle key={fila.etiqueta} cx="20" cy="20" r="17" pathLength="100" stroke="currentColor"
              className={fila.trazo} strokeDasharray={`${porcentaje} ${100 - porcentaje}`} strokeDashoffset={-anteriores / total * 100} />;
          })}
        </svg>
        <p className="text-center text-lg leading-tight font-semibold tabular-nums">{total}<span className={`block text-xs font-normal ${suave}`}>Total</span></p>
      </div>
      <Leyenda filas={filas} />
    </div>
  </section>;
}

function MediosPago({ cobros }: { cobros: PanelAdmin["cobros"] }) {
  const total = Number(cobros.total);
  const filas = [
    { etiqueta: "Efectivo", valor: cobros.efectivo, color: "bg-green-600" },
    { etiqueta: "Transferencia", valor: cobros.transferencia, color: "bg-blue-500" },
    { etiqueta: "Tarjeta", valor: cobros.tarjeta, color: "bg-violet-500" },
  ];
  return <section className={seccion}>
    <h3 className={subtitulo}>Ingresos por medio de pago</h3>
    <div aria-hidden="true" className="mb-4 flex h-2.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10">
      {filas.map((fila) => <span key={fila.etiqueta} className={fila.color}
        style={{ width: `${total ? Number(fila.valor) / total * 100 : 0}%` }} />)}
    </div>
    <Leyenda filas={filas} />
  </section>;
}
