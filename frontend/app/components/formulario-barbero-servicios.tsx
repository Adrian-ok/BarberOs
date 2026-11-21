import { useEffect } from "react";
import { Link, useFetcher, useLocation } from "react-router";
import type { action } from "../routes/admin-barbero-detalle";
import type { DetalleBarbero } from "../lib/api.server";
import { botonPrincipal, ErrorFormulario } from "./pagina-auth";
import { Modal } from "./modal";

export function FormularioBarberoServicios({ detalle, onCerrar, onCompletado }: {
  detalle: DetalleBarbero; onCerrar: () => void; onCompletado: (mensaje: string) => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const { pathname, search } = useLocation();
  const pendiente = fetcher.state !== "idle";
  const error = fetcher.data?.error;

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.mensaje) onCompletado(fetcher.data.mensaje);
  }, [fetcher.state, fetcher.data, onCompletado]);

  return <Modal titulo="Editar servicios habilitados" onCerrar={onCerrar} pendiente={pendiente}>
    <p className="mb-3 break-words font-medium">{detalle.barbero.nombre}</p>
    <p className="mb-5 text-sm text-neutral-600 dark:text-neutral-400">
      Seleccioná los servicios que realiza. Los inactivos conservan su asignación, pero no se ofrecen hasta que se reactiven.
    </p>
    <fetcher.Form method="post" action={`${pathname}${search}`} className="space-y-5">
      <input type="hidden" name="operacion" value="servicios" />
      <fieldset disabled={pendiente} className="space-y-2">
        <legend className="sr-only">Servicios del barbero</legend>
        {detalle.servicios.map((servicio) => <label key={servicio.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-neutral-200 p-3 dark:border-white/15">
          <input type="checkbox" name="servicios" value={servicio.id} defaultChecked={servicio.asignado}
            className="mt-1 h-5 w-5 shrink-0 accent-blue-700" />
          <span className="min-w-0 break-words">
            {servicio.nombre}
            {!servicio.activo ? <span className="mt-1 block text-xs text-neutral-500 dark:text-neutral-400">Inactivo en el catálogo. Podés conservar o quitar la asignación.</span> : null}
          </span>
        </label>)}
      </fieldset>
      {detalle.servicios.length === 0 ? <p className="text-sm text-neutral-600 dark:text-neutral-400">
        No hay servicios activos para asignar. <Link to="/admin/servicios" className="text-blue-700 underline dark:text-blue-400">Ir a Servicios</Link>.
      </p> : null}
      <p className="text-sm text-neutral-600 dark:text-neutral-400">Si no seleccionás ninguno, el barbero quedará sin servicios habilitados.</p>
      <ErrorFormulario mensaje={error?.message} />
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row">
        <button type="button" onClick={onCerrar} disabled={pendiente}
          className="rounded-full border border-neutral-300 px-6 py-3 text-sm font-medium disabled:opacity-50 dark:border-white/20">Cancelar</button>
        <button type="submit" disabled={pendiente} className={botonPrincipal}>{pendiente ? "Guardando…" : "Guardar servicios"}</button>
      </div>
    </fetcher.Form>
  </Modal>;
}
