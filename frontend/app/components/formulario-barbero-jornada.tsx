import { useEffect, useRef, useState } from "react";
import { useFetcher, useLocation } from "react-router";
import type { action } from "../routes/admin-barbero-detalle";
import type { HorarioLaboral } from "../lib/api.server";
import { botonPrincipal, Campo, ErrorFormulario } from "./pagina-auth";
import { Modal } from "./modal";

export const diasLaborales = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export function FormularioBarberoJornada({ dia, horarios, onCerrar, onCompletado }: {
  dia: number; horarios: HorarioLaboral[]; onCerrar: () => void; onCompletado: (mensaje: string) => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const { pathname, search } = useLocation();
  const [bloques, setBloques] = useState(() => horarios.filter((h) => h.dia_semana === dia)
    .map((h, indice) => ({ clave: indice, hora_inicio: h.hora_inicio, hora_fin: h.hora_fin })));
  const siguienteClave = useRef(bloques.length);
  const pendiente = fetcher.state !== "idle";
  const error = fetcher.data?.error;

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.mensaje) onCompletado(fetcher.data.mensaje);
  }, [fetcher.state, fetcher.data, onCompletado]);

  function actualizar(clave: number, campo: "hora_inicio" | "hora_fin", valor: string) {
    setBloques((anteriores) => anteriores.map((b) => b.clave === clave ? { ...b, [campo]: valor } : b));
  }

  return <Modal titulo={`Editar jornada del ${diasLaborales[dia - 1].toLowerCase()}`} onCerrar={onCerrar} pendiente={pendiente}>
    <p className="mb-5 text-sm text-neutral-600 dark:text-neutral-400">
      Horario habitual de este día, entre 08:00 y 20:00. Los cambios no afectan a los otros días.
    </p>
    <fetcher.Form method="post" action={`${pathname}${search}`} className="space-y-5">
      <input type="hidden" name="operacion" value="jornada" />
      <input type="hidden" name="dia_semana" value={dia} />
      <input type="hidden" name="bloques" value={JSON.stringify(bloques.map(({ hora_inicio, hora_fin }) => ({ hora_inicio, hora_fin })))} />
      <fieldset disabled={pendiente} className="space-y-4">
        <legend className="sr-only">Tramos del día</legend>
        {bloques.map((bloque, indice) => <div key={bloque.clave} className="rounded-xl border border-neutral-200 p-4 dark:border-white/15">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm font-medium">Tramo {indice + 1}</p>
            <button type="button" onClick={() => setBloques((anteriores) => anteriores.filter((b) => b.clave !== bloque.clave))}
              aria-label={`Quitar tramo ${indice + 1}`} className="px-2 py-2 text-sm text-blue-700 underline dark:text-blue-400">Quitar</button>
          </div>
          <div className="grid gap-4 min-[400px]:grid-cols-2">
            <Campo name={`inicio-${bloque.clave}`} label="Inicio" type="time" min="08:00" max="19:59" step={60} required
              value={bloque.hora_inicio} onChange={(event) => actualizar(bloque.clave, "hora_inicio", event.target.value)}
              error={error?.campos?.[`bloques.${indice}.hora_inicio`]} />
            <Campo name={`fin-${bloque.clave}`} label="Fin" type="time" min="08:01" max="20:00" step={60} required
              value={bloque.hora_fin} onChange={(event) => actualizar(bloque.clave, "hora_fin", event.target.value)}
              error={error?.campos?.[`bloques.${indice}.hora_fin`]} />
          </div>
        </div>)}
        {bloques.length === 0 ? <p className="rounded-xl bg-neutral-50 p-4 text-sm dark:bg-white/5">
          Sin jornada. Al guardar, este día quedará sin atención para el barbero.
        </p> : null}
        <button type="button" onClick={() => {
          const clave = siguienteClave.current++;
          setBloques((anteriores) => [...anteriores, { clave, hora_inicio: "", hora_fin: "" }]);
        }} className="rounded-full border border-neutral-300 px-5 py-3 text-sm font-medium dark:border-white/20">Añadir tramo</button>
      </fieldset>
      <ErrorFormulario mensaje={error?.message} />
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row">
        <button type="button" onClick={onCerrar} disabled={pendiente}
          className="rounded-full border border-neutral-300 px-6 py-3 text-sm font-medium disabled:opacity-50 dark:border-white/20">Cancelar</button>
        <button type="submit" disabled={pendiente} className={botonPrincipal}>{pendiente ? "Guardando…" : "Guardar jornada"}</button>
      </div>
    </fetcher.Form>
  </Modal>;
}
