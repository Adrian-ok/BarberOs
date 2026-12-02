import { DateTime } from "luxon";
import { useState } from "react";
import { data, Link, redirect, useFetcher, useLocation, useParams, useRevalidator } from "react-router";
import type { Route } from "./+types/barbero-reserva-detalle";
import { api, errorApi, type ErrorApi, type ReservaBarbero, type ServicioAtencion, type ReprogramacionBarbero } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaBarbero } from "../components/pagina-barbero";
import { PaginaAdmin } from "../components/pagina-admin";
import { EstadoReserva } from "../components/estado-reserva";
import { fechaReserva, precioReserva, ResumenReserva } from "../components/flujo-reserva";
import { FormularioAtencion } from "../components/formulario-atencion";
import { FormularioReprogramacionBarbero } from "../components/formulario-reprogramacion-barbero";
import { Modal } from "../components/modal";

export function meta() { return [{ title: "Detalle de reserva — BarberOs" }]; }
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });

function contextoReserva(request: Request, params: { id: string; barberoId?: string }) {
  const filtros = new URL(request.url).searchParams;
  const fecha = filtros.get("fecha") ?? "";
  const vista = filtros.get("vista") === "semana" ? "semana" : "dia";
  const query = new URLSearchParams();
  const { barberoId } = params;
  if (barberoId) query.set("barbero", barberoId);
  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= "0001-01-01" && DateTime.fromISO(fecha).isValid) {
    query.set("fecha", fecha);
    query.set("vista", vista);
  }
  const prefijo = barberoId ? `/barberos/${encodeURIComponent(barberoId)}` : "/barbero";
  return {
    rol: barberoId ? "administrador" as const : "barbero" as const,
    ruta: `${prefijo}/reservas/${encodeURIComponent(params.id)}`,
    volver: `${barberoId ? "/admin" : "/barbero"}/agenda${query.size ? `?${query}` : ""}`,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const contexto = contextoReserva(request, params);
  await requerirRol(request, contexto.rol);
  const form = await request.formData();
  const texto = (campo: string) => typeof form.get(campo) === "string" ? String(form.get(campo)) : "";
  const fallo = (error: ErrorApi["error"], status: number) =>
    data({ error, revisar: status === 409 }, { status, headers: { "Cache-Control": "no-store" } });
  const accion = texto("accion") || "atencion";
  if (accion !== "atencion" && accion !== "reprogramar" && accion !== "cancelar" && accion !== "ausencia") {
    return fallo({ message: "La acción no es válida." }, 400);
  }
  const response = await api(request, `${contexto.ruta}/${accion}`,
    accion === "reprogramar" ? {
      fecha: texto("fecha"), hora: texto("hora"), revision: texto("revision"),
    } : accion === "cancelar" ? {
      motivo_cancelacion: texto("motivo_cancelacion"), revision: texto("revision"),
    } : accion === "ausencia" ? {
      revision: texto("revision"),
    } : {
      servicio: texto("servicio"), importe: texto("importe"), medio_pago: texto("medio_pago"),
      observacion: texto("observacion"), revision: texto("revision"),
    });
  if (!response.ok) return fallo(await errorApi(response), response.status);
  const volver = new URL(contexto.volver, request.url);
  if (accion === "reprogramar") {
    const resultado = await response.json() as { fecha: string };
    volver.searchParams.set("fecha", resultado.fecha);
    if (!volver.searchParams.has("vista")) volver.searchParams.set("vista", "dia");
    if (contexto.rol === "administrador") volver.searchParams.set("reprogramada", "1");
  } else if (accion === "cancelar") {
    volver.searchParams.set("cancelada", "1");
  } else if (accion === "ausencia") {
    volver.searchParams.set("ausente", "1");
  } else if (contexto.rol === "administrador") {
    volver.searchParams.set("atencionCargada", "1");
  }
  return redirect(volver.pathname + volver.search, { status: 303, headers: { "Cache-Control": "no-store" } });
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { rol, ruta, volver } = contextoReserva(request, params);
  await requerirRol(request, rol);
  const vacio = { reserva: null, servicios: [] as ServicioAtencion[], reprogramacion: null as ReprogramacionBarbero | null };
  if (new URL(request.url).searchParams.get("opciones") === "reprogramar") {
    const response = await api(request, `${ruta}/opciones-reprogramacion`);
    if (!response.ok) return data({ ...vacio, error: (await errorApi(response)).message, volver },
      { status: response.status, headers: { "Cache-Control": "no-store" } });
    return data({ ...vacio, reprogramacion: await response.json() as ReprogramacionBarbero, error: null, volver },
      { headers: { "Cache-Control": "no-store" } });
  }
  const response = await api(request, ruta);
  if (!response.ok) return data({ ...vacio, error: (await errorApi(response)).message, volver },
    { status: response.status, headers: { "Cache-Control": "no-store" } });
  const { reserva, servicios } = await response.json() as { reserva: ReservaBarbero; servicios: ServicioAtencion[] };
  return data({ ...vacio, reserva, servicios, error: null, volver }, { headers: { "Cache-Control": "no-store" } });
}

export default function DetalleReservaBarbero({ loaderData }: Route.ComponentProps) {
  const { reserva, servicios, error, volver } = loaderData;
  const admin = Boolean(useParams().barberoId);
  const Pagina = admin ? PaginaAdmin : PaginaBarbero;
  // Congelar la revisión y los valores al abrir; una revalidación no confirma cambios silenciosamente.
  const [atencion, setAtencion] = useState<{ reserva: ReservaBarbero; servicios: ServicioAtencion[] } | null>(null);
  const [reprogramando, setReprogramando] = useState(false);
  const [cancelando, setCancelando] = useState<ReservaBarbero | null>(null);
  const [marcandoAusencia, setMarcandoAusencia] = useState<ReservaBarbero | null>(null);
  const revalidator = useRevalidator();
  return <Pagina titulo="Detalle de reserva">
    <Link to={volver} className="text-sm font-medium text-blue-700 underline underline-offset-4 dark:text-blue-400">
      Volver a la agenda
    </Link>
    {error || !reserva ? <p role="alert" className="mt-8">{error ?? "La reserva ya no está disponible."}</p> : <>
      <div className="mt-8"><EstadoReserva estado={reserva.estado} /></div>
      <div className="mt-6">
        <ResumenReserva filas={[
          { etiqueta: "Cliente", valor: reserva.cliente },
          {
            etiqueta: "Teléfono", valor: <a href={`tel:${reserva.cliente_telefono.replace(/[^\d+]/g, "")}`}
              className="text-blue-700 underline underline-offset-4 dark:text-blue-400">{reserva.cliente_telefono}</a>
          },
          {
            etiqueta: "Correo electrónico", valor: <a href={`mailto:${reserva.cliente_email}`}
              className="text-blue-700 underline underline-offset-4 dark:text-blue-400">{reserva.cliente_email}</a>
          },
          { etiqueta: "Servicio", valor: reserva.servicio },
          { etiqueta: "Fecha", valor: fechaReserva(reserva.fecha) },
          { etiqueta: "Horario", valor: `${reserva.hora_inicio} a ${reserva.hora_fin}` },
          { etiqueta: "Duración estimada", valor: `${reserva.duracion_minutos} minutos` },
          { etiqueta: "Precio de referencia al reservar", valor: precioReserva(reserva.precio_referencia) },
          { etiqueta: "Barbero", valor: reserva.barbero },
          { etiqueta: "Número de reserva", valor: reserva.id },
        ]} />
      </div>
      {reserva.estado === "confirmada" ? <section aria-labelledby="acciones-reserva" className="mt-10 border-t border-neutral-200 pt-8 dark:border-white/15">
        <h2 id="acciones-reserva" className="text-xl font-semibold">Acciones de la reserva</h2>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={() => setAtencion({ reserva, servicios })}
            className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-medium text-white hover:bg-blue-800">
            Registrar atención y cobro
          </button>
          <button type="button" disabled={!reserva.puede_reprogramar} onClick={() => setReprogramando(true)}
            aria-describedby={!reserva.puede_reprogramar ? "plazo-acciones" : undefined}
            className="rounded-lg border border-neutral-300 px-5 py-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/20">
            Reprogramar
          </button>
          <button type="button" disabled={!reserva.puede_cancelar || revalidator.state !== "idle"}
            onClick={() => setCancelando(reserva)}
            aria-describedby={!reserva.puede_cancelar ? "plazo-acciones" : undefined}
            className="rounded-lg border border-red-300 px-5 py-3 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-400/40 dark:text-red-400 dark:hover:bg-red-950/30">
            Cancelar reserva
          </button>
          <button type="button" disabled={!reserva.puede_marcar_ausencia || revalidator.state !== "idle"}
            onClick={() => setMarcandoAusencia(reserva)}
            aria-describedby={!reserva.puede_marcar_ausencia ? "tolerancia-acciones" : undefined}
            className="rounded-lg border border-amber-300 px-5 py-3 text-sm font-medium text-amber-800 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-400/40 dark:text-amber-300 dark:hover:bg-amber-950/30">
            Marcar ausencia
          </button>
        </div>
        {!reserva.puede_cancelar || !reserva.puede_reprogramar ? <p id="plazo-acciones" className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
          Solo podés cancelar o reprogramar antes de la hora de inicio del turno.
        </p> : null}
        {!reserva.puede_marcar_ausencia ? <p id="tolerancia-acciones" className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
          Marcar ausencia se habilita 10 minutos después del horario de inicio del turno.
        </p> : null}
      </section> : null}
    </>}
    {atencion ? <FormularioAtencion reserva={atencion.reserva} servicios={atencion.servicios}
      onCerrar={() => setAtencion(null)} onRevisar={() => { setAtencion(null); revalidator.revalidate(); }} /> : null}
    {reprogramando && reserva ? <FormularioReprogramacionBarbero
      onCerrar={() => setReprogramando(false)} onRevisar={() => { setReprogramando(false); revalidator.revalidate(); }} /> : null}
    {cancelando ? <ConfirmarCancelacion reserva={cancelando} actor={admin ? "administrador" : "barbero"}
      onCerrar={() => setCancelando(null)}
      onRevisar={() => { setCancelando(null); revalidator.revalidate(); }} /> : null}
    {marcandoAusencia ? <ConfirmarAusencia reserva={marcandoAusencia}
      onCerrar={() => setMarcandoAusencia(null)}
      onRevisar={() => { setMarcandoAusencia(null); revalidator.revalidate(); }} /> : null}
  </Pagina>;
}

function ConfirmarCancelacion({ reserva, actor, onCerrar, onRevisar }: {
  reserva: ReservaBarbero; actor: string; onCerrar: () => void; onRevisar: () => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const { pathname, search } = useLocation();
  const [motivo, setMotivo] = useState("");
  const pendiente = fetcher.state !== "idle";
  const error = fetcher.data?.error;
  const errorMotivo = error?.campos?.motivo_cancelacion;
  return <Modal titulo="Cancelar reserva" onCerrar={onCerrar} pendiente={pendiente}>
    <p className="mb-5 text-sm text-neutral-600 dark:text-neutral-400">
      El turno se conservará en el historial y el horario quedará disponible para otras reservas.
    </p>
    <ResumenReserva filas={[
      { etiqueta: "Cliente", valor: reserva.cliente },
      { etiqueta: "Servicio", valor: reserva.servicio },
      { etiqueta: "Fecha", valor: fechaReserva(reserva.fecha) },
      { etiqueta: "Horario", valor: `${reserva.hora_inicio} a ${reserva.hora_fin}` },
    ]} />
    <fetcher.Form method="post" action={pathname + search} className="mt-6 space-y-5">
      <input type="hidden" name="accion" value="cancelar" />
      <input type="hidden" name="revision" value={reserva.revision} />
      <div>
        <label htmlFor="motivo-cancelacion-barbero" className="mb-2 block text-sm font-medium">
          Motivo de cancelación (opcional)
        </label>
        <textarea id="motivo-cancelacion-barbero" name="motivo_cancelacion" rows={3} maxLength={500}
          value={motivo} onChange={(event) => setMotivo(event.target.value)} disabled={pendiente}
          aria-invalid={Boolean(errorMotivo)} aria-describedby={`ayuda-motivo-barbero${errorMotivo ? " error-motivo-barbero" : ""}`}
          className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/20 dark:border-white/20 dark:bg-gray-950 dark:focus:border-blue-400" />
        <p id="ayuda-motivo-barbero" className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
          Máximo 500 caracteres. Si lo dejás vacío se registrará «Cancelada por el {actor}.».
        </p>
        {errorMotivo ? <p id="error-motivo-barbero" className="mt-2 text-sm text-red-700 dark:text-red-400">{errorMotivo}</p> : null}
      </div>
      {error ? <div>
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error.message}</p>
        {fetcher.data?.revisar ? <button type="button" onClick={onRevisar} disabled={pendiente}
          className="mt-2 text-sm underline">Cerrar y revisar reserva</button> : null}
      </div> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <button type="button" onClick={onCerrar} disabled={pendiente}
          className="rounded-lg border border-neutral-300 px-5 py-3 text-sm font-medium disabled:opacity-50 dark:border-white/20">
          Conservar turno
        </button>
        <button type="submit" disabled={pendiente}
          className="rounded-lg bg-red-700 px-5 py-3 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50 dark:bg-red-600 dark:hover:bg-red-500">
          {pendiente ? "Cancelando…" : "Confirmar cancelación"}
        </button>
      </div>
    </fetcher.Form>
  </Modal>;
}

function ConfirmarAusencia({ reserva, onCerrar, onRevisar }: {
  reserva: ReservaBarbero; onCerrar: () => void; onRevisar: () => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const { pathname, search } = useLocation();
  const pendiente = fetcher.state !== "idle";
  const error = fetcher.data?.error;
  return <Modal titulo="Marcar ausencia" onCerrar={onCerrar} pendiente={pendiente}>
    <p className="mb-5 text-sm text-neutral-600 dark:text-neutral-400">
      El turno se conservará en el historial como «Ausente» y el horario no quedará disponible para otras reservas.
    </p>
    <ResumenReserva filas={[
      { etiqueta: "Cliente", valor: reserva.cliente },
      { etiqueta: "Servicio", valor: reserva.servicio },
      { etiqueta: "Fecha", valor: fechaReserva(reserva.fecha) },
      { etiqueta: "Horario", valor: `${reserva.hora_inicio} a ${reserva.hora_fin}` },
    ]} />
    <fetcher.Form method="post" action={pathname + search} className="mt-6 space-y-5">
      <input type="hidden" name="accion" value="ausencia" />
      <input type="hidden" name="revision" value={reserva.revision} />
      {error ? <div>
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error.message}</p>
        {fetcher.data?.revisar ? <button type="button" onClick={onRevisar} disabled={pendiente}
          className="mt-2 text-sm underline">Cerrar y revisar reserva</button> : null}
      </div> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <button type="button" onClick={onCerrar} disabled={pendiente}
          className="rounded-lg border border-neutral-300 px-5 py-3 text-sm font-medium disabled:opacity-50 dark:border-white/20">
          Volver
        </button>
        <button type="submit" disabled={pendiente}
          className="rounded-lg bg-amber-700 px-5 py-3 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-50 dark:bg-amber-600 dark:hover:bg-amber-500">
          {pendiente ? "Marcando…" : "Confirmar ausencia"}
        </button>
      </div>
    </fetcher.Form>
  </Modal>;
}
