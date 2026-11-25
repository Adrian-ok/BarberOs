import { useEffect, useRef, useState } from "react";
import { useFetcher, useLocation } from "react-router";
import type { action, loader } from "../routes/barbero-reserva-detalle";
import type { ReprogramacionBarbero } from "../lib/api.server";
import { fechaReserva } from "./flujo-reserva";
import { Modal } from "./modal";

const campo = "mt-2 w-full rounded-xl border border-neutral-300 bg-white px-3 py-3 text-base focus:outline-2 focus:outline-blue-700 disabled:opacity-50 dark:border-white/20 dark:bg-gray-950 dark:focus:outline-blue-400";

export function FormularioReprogramacionBarbero({ id, onCerrar, onRevisar }: {
  id: string; onCerrar: () => void; onRevisar: () => void;
}) {
  const { search } = useLocation();
  const consulta = new URLSearchParams(search);
  consulta.set("opciones", "reprogramar");
  const ruta = `/barbero/reservas/${id}?${consulta}`;
  const opciones = useFetcher<typeof loader>();
  const { load } = opciones;
  const guardar = useFetcher<typeof action>();
  const [datos, setDatos] = useState<ReprogramacionBarbero | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [hora, setHora] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  const error = guardar.data?.error;
  const pendiente = guardar.state !== "idle";

  useEffect(() => { load(ruta); }, [load, ruta]);
  useEffect(() => {
    if (opciones.state === "idle" && opciones.data?.reprogramacion) {
      // Una revalidación automática no reemplaza la revisión que el barbero está confirmando.
      const recibidos = opciones.data.reprogramacion;
      setDatos((actuales) => actuales ?? recibidos);
    }
  }, [opciones.state, opciones.data]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  const fechaActual = datos?.reserva.fecha;
  const seleccionada = fecha ?? (datos?.dias.some((d) => d.fecha === fechaActual && d.horas.length) ? fechaActual : "") ?? "";
  const horas = datos?.dias.find((d) => d.fecha === seleccionada)?.horas ?? [];
  const disponible = horas.some((h) => h.inicio === hora);
  const distinta = seleccionada !== fechaActual || hora !== datos?.reserva.hora_inicio;
  const errorCarga = opciones.state === "idle" ? opciones.data?.error : null;

  return <Modal titulo="Reprogramar reserva" onCerrar={onCerrar} pendiente={pendiente}>
    {!datos ? <>
      {errorCarga ? <div role="alert">
        <p>{errorCarga}</p>
        <button type="button" onClick={() => load(ruta)} className="mt-3 text-sm underline">Reintentar</button>
      </div> : <p role="status" className="text-sm text-neutral-600 dark:text-neutral-400">Consultando horarios disponibles…</p>}
    </> : <>
      <p className="font-semibold">{datos.reserva.cliente}</p>
      <p className="mt-1 text-sm">{datos.reserva.servicio}</p>
      <div className="mt-4 border-y border-neutral-200 py-4 text-sm dark:border-white/15">
        <p className="text-neutral-600 dark:text-neutral-400">Turno actual</p>
        <p className="mt-1">{fechaReserva(datos.reserva.fecha, true)} · {datos.reserva.hora_inicio}–{datos.reserva.hora_fin}</p>
      </div>
      <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-400">
        Se conservan el barbero, el servicio, la duración y el precio. Horarios de Buenos Aires.
      </p>
      {!datos.dias.some((dia) => dia.horas.length) ? <p role="status" className="mt-5 text-sm">
        No hay horarios disponibles en los próximos siete días. Se conserva el turno original.
      </p> : <guardar.Form method="post" action={`/barbero/reservas/${id}${search}`} className="mt-5 space-y-5">
        <input type="hidden" name="accion" value="reprogramar" />
        <input type="hidden" name="revision" value={datos.reserva.revision} />
        <div>
          <label htmlFor="fecha-reprogramacion" className="text-sm font-medium">Nueva fecha</label>
          <select id="fecha-reprogramacion" name="fecha" value={seleccionada}
            onChange={(event) => { setFecha(event.target.value); setHora(""); }} required disabled={pendiente} className={campo}>
            <option value="" disabled>Seleccioná una fecha</option>
            {datos.dias.map((dia) => <option key={dia.fecha} value={dia.fecha} disabled={!dia.horas.length}>
              {fechaReserva(dia.fecha, true)}{dia.fecha === datos.hoy ? " · Hoy" : ""}{!dia.horas.length ? " · Sin horarios" : ""}
            </option>)}
          </select>
        </div>
        <div>
          <label htmlFor="hora-reprogramacion" className="text-sm font-medium">Nuevo horario</label>
          <select id="hora-reprogramacion" name="hora" value={hora} onChange={(event) => setHora(event.target.value)}
            required disabled={pendiente || !seleccionada} className={campo}>
            <option value="" disabled>Seleccioná un horario</option>
            {horas.map((opcion) => <option key={opcion.inicio} value={opcion.inicio}>{opcion.inicio}–{opcion.fin}</option>)}
          </select>
        </div>
        {hora && !distinta ? <p className="text-sm text-neutral-600 dark:text-neutral-400">Elegí una fecha u hora diferente del turno actual.</p> : null}
        {error ? <div>
          <p ref={errorRef} role="alert" tabIndex={-1} className="text-sm text-red-700 outline-none dark:text-red-400">{error.message}</p>
          {guardar.data?.revisar ? <button type="button" onClick={onRevisar} disabled={pendiente} className="mt-2 text-sm underline">
            Cerrar y revisar reserva
          </button> : null}
        </div> : null}
        <button type="submit" disabled={pendiente || !disponible || !distinta}
          className="w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
          {pendiente ? "Reprogramando…" : "Confirmar reprogramación"}
        </button>
      </guardar.Form>}
    </>}
  </Modal>;
}
