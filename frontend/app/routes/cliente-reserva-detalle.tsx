import { useCallback, useEffect, useState } from "react";
import { data, Link, useFetcher, useLocation, useRevalidator, useSearchParams } from "react-router";
import type { Route } from "./+types/cliente-reserva-detalle";
import { api, errorApi, type DetalleReserva, type ErrorApi } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaCliente } from "../components/pagina-cliente";
import { EstadoReserva } from "../components/estado-reserva";
import { fechaReserva, precioReserva, ResumenReserva } from "../components/flujo-reserva";
import { Modal } from "../components/modal";

export function meta() { return [{ title: "Detalle de reserva — BarberOs" }]; }
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });

const idValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const urlHistorial = (pagina: number) => `/cliente/historial${pagina > 1 ? `?pagina=${pagina}` : ""}`;
const botonAccion = "rounded-full border px-6 py-3 text-sm font-medium";

function paginaValida(valor: string | null) {
  return valor && /^[1-9]\d*$/.test(valor) && Number(valor) <= 2147483647 ? Number(valor) : 1;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requerirRol(request, "cliente");
  const pagina = paginaValida(new URL(request.url).searchParams.get("pagina"));
  if (!idValido.test(params.id)) {
    return data({ reserva: null, error: "No encontramos la reserva.", pagina, puedeCancelar: false, puedeReprogramar: false },
      { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const response = await api(request, `/reservas/${encodeURIComponent(params.id)}`);
  if (!response.ok) {
    return data({ reserva: null, error: (await errorApi(response)).message, pagina, puedeCancelar: false, puedeReprogramar: false },
      { status: response.status, headers: { "Cache-Control": "no-store" } });
  }
  const reserva = (await response.json() as { reserva: DetalleReserva }).reserva;
  return data({
    reserva, error: null, pagina,
    puedeCancelar: reserva.puede_cancelar,
    puedeReprogramar: reserva.puede_reprogramar,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function action({ request, params }: Route.ActionArgs) {
  await requerirRol(request, "cliente");
  const fallo = (error: ErrorApi["error"], status: number) =>
    data({ error, mensaje: null, actualizar: status === 409 }, { status });
  if (!idValido.test(params.id)) {
    return fallo({ message: "No encontramos la reserva." }, 404);
  }
  const form = await request.formData();
  const texto = (campo: string) => typeof form.get(campo) === "string" ? String(form.get(campo)) : "";
  const response = await api(request, `/reservas/${encodeURIComponent(params.id)}/cancelar`, {
    motivo_cancelacion: texto("motivo_cancelacion"), revision: texto("revision"),
  });
  if (!response.ok) {
    return fallo(await errorApi(response), response.status);
  }
  const resultado = await response.json() as { mensaje: string };
  return data({ error: null, mensaje: resultado.mensaje, actualizar: false });
}

export default function DetalleReserva({ loaderData }: Route.ComponentProps) {
  const { reserva, error, pagina, puedeCancelar, puedeReprogramar } = loaderData;
  const [params] = useSearchParams();
  const revalidator = useRevalidator();
  const [reservaACancelar, setReservaACancelar] = useState<DetalleReserva | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [errorCancelacion, setErrorCancelacion] = useState("");
  const cerrar = useCallback(() => setReservaACancelar(null), []);
  const completado = useCallback((texto: string) => { setReservaACancelar(null); setMensaje(texto); setErrorCancelacion(""); }, []);
  const conflicto = useCallback((texto: string) => {
    setReservaACancelar(null);
    setErrorCancelacion(texto);
    revalidator.revalidate();
  }, [revalidator]);
  return <PaginaCliente titulo="Detalle de reserva">
    <Link to={urlHistorial(pagina)} className="text-sm font-medium text-blue-700 underline underline-offset-4 dark:text-blue-400">
      Volver al historial
    </Link>
    {error || !reserva ? <div role="alert" className="mt-8 rounded-xl border border-red-200 p-5 dark:border-red-400/30">
      <p>{error ?? "No encontramos la reserva."}</p>
    </div> : <>
      {mensaje || (params.get("reprogramada") === "1" && reserva.estado === "confirmada") ? <p role="status" className="mt-6 text-blue-700 dark:text-blue-400">
        {mensaje || "Tu reserva fue reprogramada. Se conservó el mismo número de reserva."}
      </p> : null}
      {errorCancelacion ? <p role="alert" className="mt-6 text-red-700 dark:text-red-400">{errorCancelacion}</p> : null}
      <div className="mt-8"><EstadoReserva estado={reserva.estado} /></div>
      <div className="mt-6">
        <ResumenReserva filas={[
          { etiqueta: "Servicio", valor: reserva.servicio },
          { etiqueta: "Duración estimada", valor: `${reserva.duracion_minutos} minutos` },
          { etiqueta: "Barbero", valor: reserva.barbero },
          { etiqueta: "Fecha", valor: fechaReserva(reserva.fecha) },
          { etiqueta: "Horario", valor: `${reserva.hora_inicio} a ${reserva.hora_fin} · Buenos Aires` },
          { etiqueta: "Precio de referencia al reservar", valor: precioReserva(reserva.precio_referencia) },
          { etiqueta: "Cliente", valor: reserva.cliente },
          { etiqueta: "Número de reserva", valor: reserva.id },
          ...(reserva.estado === "cancelada" ? [{ etiqueta: "Motivo de cancelación", valor: reserva.motivo_cancelacion ?? "No registrado." }] : []),
        ]} />
      </div>
      {puedeCancelar || puedeReprogramar ? <section aria-labelledby="acciones-reserva" className="mt-10 border-t border-neutral-200 pt-8 dark:border-white/10">
        <h2 id="acciones-reserva" className="text-lg font-medium">Acciones</h2>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          {puedeCancelar ? <button type="button" disabled={revalidator.state !== "idle"}
            onClick={() => { setMensaje(""); setErrorCancelacion(""); setReservaACancelar(reserva); }}
            className={`${botonAccion} border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-400/40 dark:text-red-400 dark:hover:bg-red-950/30`}>
            Cancelar reserva
          </button> : null}
          {puedeReprogramar ? <Link to={`/cliente/reservar?${new URLSearchParams({ reprogramar: reserva.id, pagina: String(pagina) })}`}
            className={`${botonAccion} text-center border-neutral-300 hover:bg-neutral-100 dark:border-white/20 dark:hover:bg-white/10`}>
            Reprogramar
          </Link> : null}
        </div>
      </section> : null}
      {reserva.estado === "confirmada" && !puedeCancelar && !puedeReprogramar ? <p className="mt-5 text-sm text-neutral-600 dark:text-neutral-400">
        Solo podés cancelar o reprogramar con al menos dos horas de anticipación al inicio del turno.
      </p> : null}
    </>}
    {reservaACancelar ? <ConfirmarCancelacion reserva={reservaACancelar} onCerrar={cerrar} onCompletado={completado} onConflicto={conflicto} /> : null}
  </PaginaCliente>;
}

function ConfirmarCancelacion({ reserva, onCerrar, onCompletado, onConflicto }: {
  reserva: DetalleReserva; onCerrar: () => void; onCompletado: (mensaje: string) => void; onConflicto: (mensaje: string) => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const { search } = useLocation();
  const [motivo, setMotivo] = useState("");
  const pendiente = fetcher.state !== "idle";
  const error = fetcher.data?.error;
  const errorMotivo = error?.campos?.motivo_cancelacion;
  useEffect(() => {
    if (fetcher.state !== "idle") return;
    if (fetcher.data?.mensaje) onCompletado(fetcher.data.mensaje);
    else if (fetcher.data?.actualizar && fetcher.data.error) onConflicto(fetcher.data.error.message);
  }, [fetcher.state, fetcher.data, onCompletado, onConflicto]);

  return <Modal titulo="Cancelar reserva" onCerrar={onCerrar} pendiente={pendiente}>
    <p className="mb-5 text-sm text-neutral-600 dark:text-neutral-400">
      El turno se conservará en tu historial y el horario quedará disponible para otras reservas.
    </p>
    <ResumenReserva filas={[
      { etiqueta: "Servicio", valor: reserva.servicio },
      { etiqueta: "Barbero", valor: reserva.barbero },
      { etiqueta: "Fecha", valor: fechaReserva(reserva.fecha) },
      { etiqueta: "Horario", valor: `${reserva.hora_inicio} a ${reserva.hora_fin} · Buenos Aires` },
    ]} />
    <fetcher.Form method="post" action={`/cliente/historial/${reserva.id}${search}`} className="mt-6 space-y-5">
      <input type="hidden" name="revision" value={reserva.revision} />
      <div>
        <label htmlFor="motivo-cancelacion" className="mb-2 block text-sm font-medium">Motivo de cancelación (obligatorio)</label>
        <textarea id="motivo-cancelacion" name="motivo_cancelacion" rows={3} required maxLength={500}
          value={motivo} onChange={(event) => setMotivo(event.target.value)} disabled={pendiente}
          aria-invalid={Boolean(errorMotivo)} aria-describedby={`ayuda-motivo${errorMotivo ? " error-motivo" : ""}`}
          className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/20 dark:border-white/20 dark:bg-gray-950 dark:focus:border-blue-400" />
        <p id="ayuda-motivo" className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">Máximo 500 caracteres. No se aceptan solo espacios.</p>
        {errorMotivo ? <p id="error-motivo" className="mt-2 text-sm text-red-700 dark:text-red-400">{errorMotivo}</p> : null}
      </div>
      {error ? <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error.message}</p> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <button type="button" onClick={onCerrar} disabled={pendiente}
          className={`${botonAccion} border-neutral-300 disabled:opacity-50 dark:border-white/20`}>Conservar mi turno</button>
        <button type="submit" disabled={pendiente || !motivo.trim()}
          className="rounded-full bg-red-700 px-6 py-3 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50 dark:bg-red-600 dark:hover:bg-red-500">
          {pendiente ? "Cancelando…" : "Confirmar cancelación"}
        </button>
      </div>
    </fetcher.Form>
  </Modal>;
}
