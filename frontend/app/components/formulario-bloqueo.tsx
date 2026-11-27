import { DateTime } from "luxon";
import { useState } from "react";
import { Link, useFetcher } from "react-router";
import type { AgendaBarbero } from "../lib/api.server";
import type { action } from "../routes/barbero-agenda";
import { botonPrincipal, Campo, enlaceAuth, ErrorFormulario } from "./pagina-auth";
import { Modal } from "./modal";

function momento(valor: string) {
  return DateTime.fromISO(valor, { zone: "America/Argentina/Buenos_Aires" }).toFormat("dd/MM/yyyy HH:mm");
}

export function FormularioBloqueo({ volver, inicio, fin }: { volver: string; inicio: string; fin: string }) {
  const fetcher = useFetcher<typeof action>();
  const [desde, setDesde] = useState(inicio);
  const [hasta, setHasta] = useState(fin);
  const pendiente = fetcher.state !== "idle";
  const previa = fetcher.data?.previa;
  const cantidad = previa?.reservas.length ?? 0;
  return <div className="max-w-xl space-y-5">
    <Link to={volver} className={enlaceAuth}>Volver a la agenda</Link>
    <ErrorFormulario mensaje={fetcher.data?.error?.message} />
    {previa ? <section className="space-y-4">
      <h2 className="text-xl font-semibold">Revisá el bloqueo</h2>
      <p>Del {momento(previa.inicio)} al {momento(previa.fin)} (Buenos Aires).</p>
      {cantidad ? <>
        <p><strong>{cantidad === 1 ? "Se cancelará 1 reserva" : `Se cancelarán ${cantidad} reservas`}</strong> con el motivo «Ausencia / cierre».</p>
        <ul className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-white/15 dark:border-white/15">
          {previa.reservas.map(t => <li key={t.id} className="py-3">
            <strong>{t.cliente}</strong> · {t.servicio}
            <p className="text-sm tabular-nums">{momento(t.inicio)} a {t.fin.slice(11)}</p>
          </li>)}
        </ul>
      </> : <p>No hay reservas para cancelar en este período.</p>}
      <fetcher.Form method="post" className="space-y-4">
        <input type="hidden" name="inicio" value={previa.inicio} />
        <input type="hidden" name="fin" value={previa.fin} />
        <input type="hidden" name="revision" value={previa.revision} />
        <button type="button" className={enlaceAuth} disabled={pendiente} onClick={() => fetcher.reset()}>Cambiar período</button>
        <button className={botonPrincipal} disabled={pendiente} name="operacion" value="bloquear">
          {cantidad ? `Bloquear y cancelar ${cantidad} ${cantidad === 1 ? "reserva" : "reservas"}` : "Bloquear horario"}
        </button>
      </fetcher.Form>
    </section> : <fetcher.Form method="post" className="space-y-4">
      <p className="text-sm">Ingresá las fechas y horas de Buenos Aires.</p>
      <Campo label="Desde" type="datetime-local" name="inicio" required value={desde} disabled={pendiente}
        onChange={e => setDesde(e.target.value)} />
      <Campo label="Hasta" type="datetime-local" name="fin" required min={desde} value={hasta} disabled={pendiente}
        onChange={e => setHasta(e.target.value)} />
      <button className={botonPrincipal} disabled={pendiente} name="operacion" value="previsualizar">Revisar reservas afectadas</button>
    </fetcher.Form>}
  </div>;
}

function LevantarBloqueo({ bloqueo }: { bloqueo: AgendaBarbero["bloqueos"][number] }) {
  const [abierto, setAbierto] = useState(false);
  const fetcher = useFetcher<typeof action>();
  const pendiente = fetcher.state !== "idle";
  return <>
    <button className={enlaceAuth} onClick={() => setAbierto(true)}>Levantar bloqueo</button>
    {abierto && <Modal titulo="Levantar bloqueo" onCerrar={() => setAbierto(false)} pendiente={pendiente}>
      <p>Del {momento(bloqueo.inicio)} al {momento(bloqueo.fin)}.</p>
      <p className="my-4">Se liberará el horario pendiente. Las reservas canceladas no se reactivarán.</p>
      <ErrorFormulario mensaje={fetcher.data?.error?.message} />
      <fetcher.Form method="post" className="mt-4">
        <input type="hidden" name="id" value={bloqueo.id} />
        <button className={botonPrincipal} name="operacion" value="levantar" disabled={pendiente}>Confirmar desbloqueo</button>
      </fetcher.Form>
    </Modal>}
  </>;
}

export function BloqueosDelPeriodo({ bloqueos }: { bloqueos: AgendaBarbero["bloqueos"] }) {
  if (!bloqueos.length) return null;
  return <section className="mb-4">
    <h2 className="text-sm font-semibold">Bloqueos del período</h2>
    <ul>{bloqueos.map(b => <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 py-2 text-sm dark:border-white/15">
      <span>{momento(b.inicio)} – {momento(b.fin)}</span>
      {b.puede_levantar && <LevantarBloqueo bloqueo={b} />}
    </li>)}</ul>
  </section>;
}
