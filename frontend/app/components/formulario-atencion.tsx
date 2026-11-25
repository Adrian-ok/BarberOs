import { useEffect, useRef, useState } from "react";
import { useFetcher, useLocation } from "react-router";
import type { action } from "../routes/barbero-reserva-detalle";
import type { ReservaBarbero, ServicioAtencion } from "../lib/api.server";
import { precioReserva } from "./flujo-reserva";
import { Modal } from "./modal";

const importeValido = /^(?:0|[1-9]\d{0,9})(?:[.,]\d{1,2})?$/;
const campo = "w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base focus:border-blue-700 focus:outline-2 focus:outline-blue-700 dark:border-white/20 dark:bg-gray-950 dark:focus:border-blue-400";

export function FormularioAtencion({ reserva, servicios, onCerrar, onRevisar }: {
  reserva: ReservaBarbero; servicios: ServicioAtencion[]; onCerrar: () => void; onRevisar: () => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const { search } = useLocation();
  const [servicio, setServicio] = useState(reserva.servicio_reservado_id);
  const [importe, setImporte] = useState(reserva.precio_referencia);
  const [observacion, setObservacion] = useState("");
  const [puedeConfirmar, setPuedeConfirmar] = useState(() => Date.now() >= new Date(reserva.inicio).getTime());
  const errorRef = useRef<HTMLParagraphElement>(null);
  const pendiente = fetcher.state !== "idle";
  const error = fetcher.data?.error;
  const montoValido = importeValido.test(importe.trim());
  const monto = Number(importe.trim().replace(",", "."));
  const cambio = servicio !== reserva.servicio_reservado_id || (montoValido && monto !== Number(reserva.precio_referencia));
  const referencia = servicios.find((s) => s.id === servicio)?.precio_referencia ?? reserva.precio_referencia;

  useEffect(() => {
    const espera = new Date(reserva.inicio).getTime() - Date.now();
    if (espera <= 0) { setPuedeConfirmar(true); return; }
    const timer = window.setTimeout(() => setPuedeConfirmar(Date.now() >= new Date(reserva.inicio).getTime()),
      Math.min(espera + 50, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [reserva.inicio]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  return <Modal titulo="Registrar atención" onCerrar={onCerrar} pendiente={pendiente}>
    <p className="break-all text-xs text-neutral-500 dark:text-neutral-400">Reserva {reserva.id}</p>
    <div className="mt-5 border-t border-neutral-200 pt-5 dark:border-white/15">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">Cliente</p>
      <p className="mt-1 font-semibold">{reserva.cliente}</p>
    </div>
    <fetcher.Form method="post" action={`/barbero/reservas/${reserva.id}${search}`} className="mt-5 space-y-5">
      <input type="hidden" name="accion" value="atencion" />
      <input type="hidden" name="revision" value={reserva.revision} />
      <fieldset disabled={pendiente} className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Servicio realizado</legend>
        {servicios.map((opcion) => <label key={opcion.id} className="flex min-h-10 items-center gap-3 text-sm">
          <input type="radio" name="servicio" value={opcion.id} checked={servicio === opcion.id} required
            onChange={() => setServicio(opcion.id)} className="size-4 accent-blue-700" />
          {opcion.nombre}
        </label>)}
        {error?.campos?.servicio ? <p className="text-sm text-red-700 dark:text-red-400">{error.campos.servicio}</p> : null}
      </fieldset>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-neutral-600 dark:text-neutral-400">Precio de referencia</span>
        <span className="font-semibold tabular-nums">{precioReserva(referencia)}</span>
      </div>
      <div>
        <label htmlFor="importe-cobrado" className="mb-2 block text-sm font-medium">Importe cobrado ($)</label>
        <input id="importe-cobrado" name="importe" type="text" inputMode="decimal" autoComplete="off"
          value={importe} onChange={(event) => setImporte(event.target.value)} disabled={pendiente}
          required maxLength={13} pattern="(?:0|[1-9][0-9]{0,9})(?:[.,][0-9]{1,2})?"
          aria-invalid={Boolean(error?.campos?.importe)} aria-describedby="ayuda-importe" className={campo} />
        <p id="ayuda-importe" className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
          Podés cobrar $0 por una cortesía. Usá hasta dos decimales, sin separador de miles.
        </p>
        {error?.campos?.importe ? <p className="mt-2 text-sm text-red-700 dark:text-red-400">{error.campos.importe}</p> : null}
      </div>
      {cambio ? <div>
        <label htmlFor="observacion-atencion" className="mb-2 block text-sm font-medium">Motivo del cambio (obligatorio)</label>
        <textarea id="observacion-atencion" name="observacion" value={observacion}
          onChange={(event) => setObservacion(event.target.value)} required maxLength={500} rows={3}
          disabled={pendiente} aria-invalid={Boolean(error?.campos?.observacion)} aria-describedby="ayuda-observacion"
          className={campo} />
        <p id="ayuda-observacion" className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
          Indicá por qué el servicio o el importe difieren de la reserva original. Máximo 500 caracteres.
        </p>
        {error?.campos?.observacion ? <p className="mt-2 text-sm text-red-700 dark:text-red-400">{error.campos.observacion}</p> : null}
      </div> : null}
      <fieldset disabled={pendiente}>
        <legend className="mb-2 text-sm font-medium">Medio de pago</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {([["efectivo", "Efectivo"], ["transferencia", "Transferencia"], ["tarjeta", "Tarjeta"]] as const).map(([valor, texto]) =>
            <label key={valor} className="flex min-h-10 items-center gap-2 text-sm">
              <input type="radio" name="medio_pago" value={valor} defaultChecked={valor === "efectivo"} required className="size-4 accent-blue-700" />
              {texto}
            </label>)}
        </div>
      </fieldset>
      {!puedeConfirmar ? <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Podés confirmar desde las {reserva.hora_inicio} del {reserva.fecha} (Buenos Aires).
      </p> : null}
      {error ? <div>
        <p ref={errorRef} role="alert" tabIndex={-1} className="text-sm text-red-700 outline-none dark:text-red-400">{error.message}</p>
        {fetcher.data?.revisar ? <button type="button" onClick={onRevisar} disabled={pendiente} className="mt-2 text-sm underline">
          Cerrar y revisar reserva
        </button> : null}
      </div> : null}
      <div className="border-t border-neutral-200 pt-5 dark:border-white/15">
        <div className="mb-4 flex items-center justify-between gap-3 font-semibold">
          <span>Total cobrado</span>
          <output htmlFor="importe-cobrado" className="text-emerald-700 tabular-nums dark:text-emerald-400">
            {montoValido ? precioReserva(String(monto)) : "—"}
          </output>
        </div>
        <button type="submit" disabled={pendiente || !puedeConfirmar || !montoValido || (cambio && !observacion.trim())}
          className="w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
          {pendiente ? "Registrando…" : "Confirmar atención y cobro"}
        </button>
      </div>
    </fetcher.Form>
  </Modal>;
}
