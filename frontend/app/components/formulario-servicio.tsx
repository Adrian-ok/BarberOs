import { useEffect } from "react";
import { useFetcher, useLocation } from "react-router";
import type { action } from "../routes/admin-servicios";
import type { Servicio } from "../lib/api.server";
import { botonPrincipal, Campo, ErrorFormulario } from "./pagina-auth";
import { Modal } from "./modal";

export type OperacionServicio =
  | { tipo: "crear" }
  | { tipo: "editar" | "estado"; servicio: Servicio };

export function FormularioServicio({ operacion, onCerrar, onCompletado }: {
  operacion: OperacionServicio; onCerrar: () => void; onCompletado: (mensaje: string) => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const { search } = useLocation();
  const servicio = operacion.tipo === "crear" ? undefined : operacion.servicio;
  const pendiente = fetcher.state !== "idle";
  const error = fetcher.data?.error;
  const titulo = operacion.tipo === "crear" ? "Crear servicio"
    : operacion.tipo === "editar" ? "Editar servicio"
    : servicio?.activo ? "Desactivar servicio" : "Reactivar servicio";

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.mensaje) onCompletado(fetcher.data.mensaje);
  }, [fetcher.state, fetcher.data, onCompletado]);

  return <Modal titulo={titulo} onCerrar={onCerrar} pendiente={pendiente}>
    <fetcher.Form method="post" action={`/admin/servicios${search}`} className="space-y-5">
      <input type="hidden" name="operacion" value={operacion.tipo} />
      {servicio ? <input type="hidden" name="id" value={servicio.id} /> : null}
      {operacion.tipo === "estado" ? <>
        <input type="hidden" name="activo" value={String(!servicio?.activo)} />
        <p className="break-words font-medium">{servicio?.nombre}</p>
        <p className="text-neutral-600 dark:text-neutral-400">{servicio?.activo
          ? "El servicio quedará inactivo. Sus datos se conservarán y podrás reactivarlo cuando lo necesites."
          : "El servicio volverá a estar activo en el catálogo."}</p>
      </> : <>
        <Campo name="nombre" label="Nombre del servicio" autoComplete="off" required minLength={2} maxLength={120}
          defaultValue={servicio?.nombre} error={error?.campos?.nombre} />
        <Campo name="precio_referencia" label="Precio de referencia (ARS)" type="number" inputMode="decimal" required
          min={0} max="9999999999.99" step="0.01" defaultValue={servicio?.precio_referencia}
          ayuda="Pesos argentinos, con hasta dos decimales. Puede ser cero y no fija el cobro final."
          error={error?.campos?.precio_referencia} />
        <Campo name="duracion_minutos" label="Duración (minutos)" type="number" inputMode="numeric" required
          min={1} max={2147483647} step={1} defaultValue={servicio?.duracion_minutos}
          ayuda="Minutos enteros mayores que cero; por ejemplo, 20 o 45."
          error={error?.campos?.duracion_minutos} />
      </>}
      <ErrorFormulario mensaje={error?.message} />
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row">
        <button type="button" onClick={onCerrar} disabled={pendiente}
          className="rounded-full border border-neutral-300 px-6 py-3 text-sm font-medium disabled:opacity-50 dark:border-white/20">Cancelar</button>
        <button type="submit" disabled={pendiente} className={botonPrincipal}>
          {pendiente ? "Guardando…" : operacion.tipo === "editar" ? "Guardar cambios" : titulo}
        </button>
      </div>
    </fetcher.Form>
  </Modal>;
}
