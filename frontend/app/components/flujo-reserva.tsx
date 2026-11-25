import { useEffect, useRef, type ReactNode } from "react";
import { Link, useNavigation } from "react-router";
import { CabeceraSesion } from "./cabecera-sesion";
import { enlaceAuth } from "./pagina-auth";

export const pasosReserva = ["servicio", "barbero", "horario", "revision", "resultado"] as const;
export type PasoReserva = typeof pasosReserva[number];
export interface SeleccionReserva { servicio: string; barbero: string; fecha: string; hora: string }
export interface ContextoReprogramacion { reprogramar: string; pagina: string }
export const seleccionVacia: SeleccionReserva = { servicio: "", barbero: "", fecha: "", hora: "" };
const etiquetas = ["Servicio", "Barbero", "Fecha y hora", "Revisión", "Resultado"];

export function urlReserva(paso: PasoReserva, seleccion: Partial<SeleccionReserva> = {}, aviso = "", contexto?: ContextoReprogramacion) {
  const params = new URLSearchParams({ paso });
  for (const [clave, valor] of Object.entries(seleccion)) if (valor) params.set(clave, valor);
  if (aviso) params.set("aviso", aviso);
  if (contexto?.reprogramar) {
    params.set("reprogramar", contexto.reprogramar);
    params.set("pagina", contexto.pagina);
  }
  return `/cliente/reservar?${params}`;
}

export const precioReserva = (valor: string) => new Intl.NumberFormat("es-AR", {
  style: "currency", currency: "ARS",
}).format(Number(valor));
export const fechaReserva = (fecha: string, corta = false) => new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires", weekday: corta ? "short" : "long",
  day: "numeric", month: corta ? "short" : "long", ...(!corta ? { year: "numeric" as const } : {}),
}).format(new Date(`${fecha}T12:00:00-03:00`));

export function FlujoReserva({ paso, titulo, children, volver, reprogramando = false }: {
  paso: PasoReserva; titulo: string; children: ReactNode; volver?: string; reprogramando?: boolean;
}) {
  const pendiente = useNavigation().state !== "idle";
  const encabezado = useRef<HTMLHeadingElement>(null);
  useEffect(() => { encabezado.current?.focus(); }, [paso]);
  const indice = pasosReserva.indexOf(paso);
  return <div className="min-h-screen bg-white text-neutral-900 dark:bg-gray-950 dark:text-stone-100">
    <div className="mx-auto max-w-5xl px-6 pb-16 sm:px-8">
      <CabeceraSesion />
      <main className="mx-auto max-w-2xl pt-10 sm:pt-16" aria-busy={pendiente}>
        <Link to={volver ?? "/cliente"} className={`text-sm ${enlaceAuth}`}>{reprogramando ? "Volver al detalle sin cambiar la reserva" : "Panel del cliente"}</Link>
        <nav aria-label="Progreso de la reserva" className="mt-8">
          <ol className="grid grid-cols-5 gap-2">
            {pasosReserva.map((p, i) => <li key={p} aria-current={p === paso ? "step" : undefined}
              className={`border-t-2 pt-3 text-xs sm:text-sm ${i <= indice ? "border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400" : "border-neutral-200 text-neutral-500 dark:border-white/15 dark:text-neutral-400"}`}>
              <span className="block tabular-nums">{i + 1}</span>
              <span className="mt-1 hidden sm:block">{etiquetas[i]}</span>
            </li>)}
          </ol>
        </nav>
        <p className="mt-6 text-sm text-neutral-500 dark:text-neutral-400">Paso {indice + 1} de 5 · {etiquetas[indice]}</p>
        <h1 ref={encabezado} tabIndex={-1} className="mt-2 text-3xl font-semibold tracking-tight outline-none sm:text-4xl">{titulo}</h1>
        {paso !== "resultado" ? <p className="mt-5 border-l-2 border-blue-700 pl-4 text-sm leading-relaxed text-neutral-600 dark:border-blue-400 dark:text-neutral-400">
          {reprogramando ? "Tu turno actual se conserva hasta confirmar los cambios. Elegir un horario no lo aparta." : "El turno se guarda al confirmar. Elegir un horario no lo aparta."}
        </p> : null}
        <p role="status" className="mt-4 min-h-5 text-sm text-blue-700 dark:text-blue-400">{pendiente ? "Cargando opciones…" : ""}</p>
        {children}
      </main>
    </div>
  </div>;
}

export function CamposSeleccion({ seleccion }: { seleccion: Partial<SeleccionReserva> }) {
  return Object.entries(seleccion).map(([nombre, valor]) => valor ? <input key={nombre} type="hidden" name={nombre} value={valor} /> : null);
}

export function CamposReprogramacion({ contexto }: { contexto: ContextoReprogramacion }) {
  return contexto.reprogramar ? <>
    <input type="hidden" name="reprogramar" value={contexto.reprogramar} />
    <input type="hidden" name="pagina" value={contexto.pagina} />
  </> : null;
}

export function AccionesReserva({ volver, children }: { volver: string; children: ReactNode }) {
  return <div className="mt-8 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
    <Link to={volver} className={`py-3 text-center text-sm ${enlaceAuth}`}>Volver</Link>
    <div className="sm:min-w-56">{children}</div>
  </div>;
}

export function ResumenReserva({ filas }: { filas: { etiqueta: string; valor: ReactNode; editar?: string }[] }) {
  return <dl className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-white/10 dark:border-white/10">
    {filas.map(({ etiqueta, valor, editar }) => <div key={etiqueta} className="flex items-start justify-between gap-4 py-4">
      <div className="min-w-0">
        <dt className="text-sm text-neutral-500 dark:text-neutral-400">{etiqueta}</dt>
        <dd className="mt-1 break-words font-medium">{valor}</dd>
      </div>
      {editar ? <Link to={editar} aria-label={`Cambiar ${etiqueta.toLowerCase()}`} className={`shrink-0 py-1 text-sm ${enlaceAuth}`}>Cambiar</Link> : null}
    </div>)}
  </dl>;
}
