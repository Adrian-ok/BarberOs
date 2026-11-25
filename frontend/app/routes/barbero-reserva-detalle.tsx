import { DateTime } from "luxon";
import { useState } from "react";
import { data, Link, redirect, useRevalidator } from "react-router";
import type { Route } from "./+types/barbero-reserva-detalle";
import { api, errorApi, type ErrorApi, type ReservaBarbero, type ServicioAtencion, type ReprogramacionBarbero } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaBarbero } from "../components/pagina-barbero";
import { EstadoReserva } from "../components/estado-reserva";
import { fechaReserva, precioReserva, ResumenReserva } from "../components/flujo-reserva";
import { FormularioAtencion } from "../components/formulario-atencion";
import { FormularioReprogramacionBarbero } from "../components/formulario-reprogramacion-barbero";

export function meta() { return [{ title: "Detalle de reserva — BarberOs" }]; }
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });

function volverAgenda(request: Request) {
  const filtros = new URL(request.url).searchParams;
  const fecha = filtros.get("fecha") ?? "";
  const vista = filtros.get("vista") === "semana" ? "semana" : "dia";
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= "0001-01-01" && DateTime.fromISO(fecha).isValid
    ? `/barbero/agenda?${new URLSearchParams({ fecha, vista })}` : "/barbero/agenda";
}

export async function action({ request, params }: Route.ActionArgs) {
  await requerirRol(request, "barbero");
  const form = await request.formData();
  const texto = (campo: string) => typeof form.get(campo) === "string" ? String(form.get(campo)) : "";
  const fallo = (error: ErrorApi["error"], status: number) =>
    data({ error, revisar: status === 409 }, { status, headers: { "Cache-Control": "no-store" } });
  const accion = texto("accion") || "atencion";
  if (accion !== "atencion" && accion !== "reprogramar") {
    return fallo({ message: "La acción no es válida." }, 400);
  }
  const response = await api(request, `/barbero/reservas/${encodeURIComponent(params.id)}/${accion}`, accion === "reprogramar" ? {
    fecha: texto("fecha"), hora: texto("hora"), revision: texto("revision"),
  } : {
    servicio: texto("servicio"), importe: texto("importe"), medio_pago: texto("medio_pago"),
    observacion: texto("observacion"), revision: texto("revision"),
  });
  if (!response.ok) return fallo(await errorApi(response), response.status);
  const volver = new URL(volverAgenda(request), request.url);
  if (accion === "reprogramar") {
    const resultado = await response.json() as { fecha: string };
    volver.searchParams.set("fecha", resultado.fecha);
    if (!volver.searchParams.has("vista")) volver.searchParams.set("vista", "dia");
  }
  return redirect(volver.pathname + volver.search, { status: 303, headers: { "Cache-Control": "no-store" } });
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requerirRol(request, "barbero");
  const volver = volverAgenda(request);
  const vacio = { reserva: null, servicios: [] as ServicioAtencion[], reprogramacion: null as ReprogramacionBarbero | null };
  if (new URL(request.url).searchParams.get("opciones") === "reprogramar") {
    const response = await api(request, `/barbero/reservas/${encodeURIComponent(params.id)}/opciones-reprogramacion`);
    if (!response.ok) return data({ ...vacio, error: (await errorApi(response)).message, volver },
      { status: response.status, headers: { "Cache-Control": "no-store" } });
    return data({ ...vacio, reprogramacion: await response.json() as ReprogramacionBarbero, error: null, volver },
      { headers: { "Cache-Control": "no-store" } });
  }
  const response = await api(request, `/barbero/reservas/${encodeURIComponent(params.id)}`);
  if (!response.ok) return data({ ...vacio, error: (await errorApi(response)).message, volver },
    { status: response.status, headers: { "Cache-Control": "no-store" } });
  const { reserva, servicios } = await response.json() as { reserva: ReservaBarbero; servicios: ServicioAtencion[] };
  return data({ ...vacio, reserva, servicios, error: null, volver }, { headers: { "Cache-Control": "no-store" } });
}

export default function DetalleReservaBarbero({ loaderData }: Route.ComponentProps) {
  const { reserva, servicios, error, volver } = loaderData;
  // Congelar la revisión y los valores al abrir; una revalidación no confirma cambios silenciosamente.
  const [atencion, setAtencion] = useState<{ reserva: ReservaBarbero; servicios: ServicioAtencion[] } | null>(null);
  const [reprogramando, setReprogramando] = useState(false);
  const revalidator = useRevalidator();
  return <PaginaBarbero titulo="Detalle de reserva">
    <Link to={volver} className="text-sm font-medium text-blue-700 underline underline-offset-4 dark:text-blue-400">
      Volver a la agenda
    </Link>
    {error || !reserva ? <p role="alert" className="mt-8">{error ?? "La reserva ya no está disponible."}</p> : <>
      <div className="mt-8"><EstadoReserva estado={reserva.estado} /></div>
      <div className="mt-6">
        <ResumenReserva filas={[
          { etiqueta: "Cliente", valor: reserva.cliente },
          { etiqueta: "Teléfono", valor: <a href={`tel:${reserva.cliente_telefono.replace(/[^\d+]/g, "")}`}
            className="text-blue-700 underline underline-offset-4 dark:text-blue-400">{reserva.cliente_telefono}</a> },
          { etiqueta: "Correo electrónico", valor: <a href={`mailto:${reserva.cliente_email}`}
            className="text-blue-700 underline underline-offset-4 dark:text-blue-400">{reserva.cliente_email}</a> },
          { etiqueta: "Servicio", valor: reserva.servicio },
          { etiqueta: "Fecha", valor: fechaReserva(reserva.fecha) },
          { etiqueta: "Horario", valor: `${reserva.hora_inicio} a ${reserva.hora_fin} · Buenos Aires` },
          { etiqueta: "Duración estimada", valor: `${reserva.duracion_minutos} minutos` },
          { etiqueta: "Precio de referencia al reservar", valor: precioReserva(reserva.precio_referencia) },
          { etiqueta: "Barbero", valor: reserva.barbero },
          { etiqueta: "Número de reserva", valor: reserva.id },
        ]} />
      </div>
      {reserva.estado === "confirmada" ? <section aria-labelledby="acciones-reserva" className="mt-10 border-t border-neutral-200 pt-8 dark:border-white/15">
        <h2 id="acciones-reserva" className="text-xl font-semibold">Acciones de la reserva</h2>
        <p id="acciones-no-disponibles" className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          Cancelar y marcar ausencia todavía no están disponibles.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={() => setAtencion({ reserva, servicios })}
            className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-medium text-white hover:bg-blue-800">
            Registrar atención y cobro
          </button>
          <button type="button" disabled={!reserva.puede_reprogramar} onClick={() => setReprogramando(true)}
            aria-describedby={!reserva.puede_reprogramar ? "plazo-reprogramacion" : undefined}
            className="rounded-lg border border-neutral-300 px-5 py-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/20">
            Reprogramar
          </button>
          {["Cancelar", "Marcar ausencia"].map((accion) =>
            <button key={accion} type="button" disabled aria-describedby="acciones-no-disponibles"
              className="cursor-not-allowed rounded-lg border border-neutral-300 px-5 py-3 text-sm font-medium opacity-50 dark:border-white/20">
              {accion}
            </button>)}
        </div>
        {!reserva.puede_reprogramar ? <p id="plazo-reprogramacion" className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
          Solo podés reprogramar antes de la hora de inicio del turno.
        </p> : null}
      </section> : null}
    </>}
    {atencion ? <FormularioAtencion reserva={atencion.reserva} servicios={atencion.servicios}
      onCerrar={() => setAtencion(null)} onRevisar={() => { setAtencion(null); revalidator.revalidate(); }} /> : null}
    {reprogramando && reserva ? <FormularioReprogramacionBarbero id={reserva.id}
      onCerrar={() => setReprogramando(false)} onRevisar={() => { setReprogramando(false); revalidator.revalidate(); }} /> : null}
  </PaginaBarbero>;
}
