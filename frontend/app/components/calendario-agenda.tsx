import { DateTime } from "luxon";
import { createContext, useContext, useState } from "react";
import { Link } from "react-router";
import { Calendar, luxonLocalizer, type DayLayoutFunction, type EventWrapperProps } from "react-big-calendar";
import type { AgendaBarbero } from "../lib/api.server";
import { Modal } from "./modal";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "./calendario-agenda.css";

const localizer = luxonLocalizer(DateTime, { firstDayOfWeek: 1 });
const EnlaceReserva = createContext({ ruta: "/barbero/reservas", filtros: "" });
const etiquetas = {
  confirmada: "Confirmada", atendida: "Atendida", ausente: "Ausente",
  libre: "Sin reserva", fuera: "Fuera de jornada", bloqueada: "Bloqueada"
};
type Turno = AgendaBarbero["turnos"][number];
interface Bloque {
  start: Date; end: Date; tipo: keyof typeof etiquetas; horario: string; turno?: Turno;
}

function bloquesAgenda(agenda: AgendaBarbero) {
  const bloques: Bloque[] = [];
  for (let i = 0; i < agenda.dias; i++) {
    const dia = DateTime.fromISO(agenda.desde).plus({ days: i });
    const fecha = dia.toISODate();
    const jornada = agenda.jornada.filter((j) => j.dia_semana === dia.weekday);
    const turnos = agenda.turnos.filter((t) => t.fecha === fecha);
    const bloqueos = agenda.bloqueos
      .filter(b => b.inicio < `${fecha}T20:00` && b.fin > `${fecha}T08:00`)
      .map(b => ({
        inicio: b.inicio > `${fecha}T08:00` ? b.inicio.slice(11) : "08:00",
        fin: b.fin < `${fecha}T20:00` ? b.fin.slice(11) : "20:00",
      }));
    function agregar(inicio: string, fin: string, tipo: Bloque["tipo"], turno?: Turno) {
      // La API ya devuelve horas de pared. La grilla usa ese mismo reloj.
      bloques.push({
        start: new Date(`${fecha}T${inicio}`), end: new Date(`${fecha}T${fin}`),
        tipo, turno, horario: `${inicio}–${fin}`
      });
    }
    for (const turno of turnos) agregar(turno.inicio, turno.fin, turno.estado, turno);
    // Un turno conserva su lugar aunque luego se edite la jornada semanal.
    const cortes = [...new Set(["08:00", "20:00", ...[...jornada, ...turnos, ...bloqueos].flatMap((t) => [t.inicio, t.fin])])].sort();
    for (let k = 1; k < cortes.length; k++) {
      const inicio = cortes[k - 1], fin = cortes[k];
      if (turnos.some((t) => t.inicio <= inicio && inicio < t.fin)) continue;
      const bloqueada = bloqueos.some(b => b.inicio <= inicio && inicio < b.fin);
      const laboral = jornada.some(j => j.inicio <= inicio && inicio < j.fin);
      agregar(inicio, fin, bloqueada ? "bloqueada" : laboral ? "libre" : "fuera");
    }
  }
  return bloques;
}

// Los intervalos de una agenda nunca se superponen. No agrupar por proximidad
// los turnos cortos o consecutivos como si se atendiesen en paralelo.
const distribuir: DayLayoutFunction<Bloque> = ({ events, slotMetrics }) => events.map((event) => {
  const { top, height } = slotMetrics.getRange(event.start, event.end);
  return { event, style: { top, height, width: 100, xOffset: 0 } };
});

function BloqueLectura({ event, style }: EventWrapperProps<Bloque>) {
  const [abierto, setAbierto] = useState(false);
  const { ruta, filtros } = useContext(EnlaceReserva);
  const { turno, tipo, horario } = event;
  const titulo = turno ? `${turno.cliente} · ${turno.servicio}` : etiquetas[tipo];
  const detalle = `${horario}${turno ? ` · ${etiquetas[tipo]}` : ""}`;
  const posicion = { top: `${style?.top}%`, height: `${style?.height}%` };
  const contenido = <>
    <span className="agenda-titulo">{titulo}</span>{" "}
    <span className="agenda-detalle">{detalle}</span>
  </>;
  if (!turno) return <div className={`agenda-bloque agenda-${tipo}`} style={posicion}
    data-largo={event.end.getTime() - event.start.getTime() > 2 * 3600_000 || undefined}>{contenido}</div>;
  return <>
    <button type="button" className={`agenda-bloque agenda-${tipo}`} style={posicion}
      title={`${titulo} · ${detalle}`} onClick={() => setAbierto(true)}>{contenido}</button>
    {abierto && <Modal titulo={turno.cliente} onCerrar={() => setAbierto(false)}>
      <p className="font-medium">{turno.servicio}</p>
      <p className="mt-2">{DateTime.fromISO(turno.fecha).setLocale("es-AR").toFormat("d 'de' LLLL, yyyy")} · {horario}</p>
      <p className="mt-2">{etiquetas[tipo]}</p>
      <Link to={`${ruta}/${turno.id}?${filtros}`} className="mt-6 inline-flex rounded-lg bg-blue-700 px-5 py-3 text-sm font-medium text-white">
        Ver reserva
      </Link>
    </Modal>}
  </>;
}

export function CalendarioAgenda({ agenda, rutaReservas = "/barbero/reservas" }: { agenda: AgendaBarbero; rutaReservas?: string }) {
  const fecha = new Date(`${agenda.fecha}T12:00`);
  const semanal = agenda.vista === "semana";
  const filtros = new URLSearchParams({ fecha: agenda.fecha, vista: agenda.vista }).toString();
  return <>
    <div role="region" aria-label={semanal ? "Agenda semanal con desplazamiento horizontal" : "Agenda diaria"}
      tabIndex={semanal ? 0 : undefined} className={`agenda-grilla ${semanal ? "agenda-semana" : "agenda-dia"}`}>
      <EnlaceReserva.Provider value={{ ruta: rutaReservas, filtros }}>
        <Calendar<Bloque> localizer={localizer} culture="es-AR" toolbar={false}
          views={["day", "week"]} view={semanal ? "week" : "day"} date={fecha}
          min={new Date(`${agenda.fecha}T08:00`)} max={new Date(`${agenda.fecha}T20:00`)}
          getNow={() => DateTime.now().setZone(agenda.zonaHoraria).setZone("local", { keepLocalTime: true }).toJSDate()}
          step={15} timeslots={4} events={bloquesAgenda(agenda)} enableAutoScroll={false}
          dayLayoutAlgorithm={distribuir} components={{ eventWrapper: BloqueLectura }}
          getDrilldownView={() => null} formats={{ timeGutterFormat: "HH:mm", dayFormat: "ccc d" }} />
      </EnlaceReserva.Provider>
    </div>
    <ul aria-label="Estados de la agenda" className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {(["confirmada", "atendida", "ausente", "bloqueada", "fuera"] as const).map((tipo) =>
        <li key={tipo}><span aria-hidden="true" className={`agenda-punto agenda-${tipo}`} />{etiquetas[tipo]}</li>)}
    </ul>
  </>;
}

export function ControlesAgenda({ fecha, vista, barbero }: {
  fecha: string; vista: AgendaBarbero["vista"]; barbero?: string;
}) {
  const dia = DateTime.fromISO(fecha).setLocale("es-AR");
  const desde = dia.startOf("week");
  const dias = vista === "dia" ? 1 : 7;
  const periodo = vista === "dia" ? dia.toFormat("cccc d 'de' LLLL, yyyy")
    : `${desde.toFormat("d MMM")} – ${desde.plus({ days: 6 }).toFormat("d MMM yyyy")}`;
  function enlace(fecha: string | null, vista: AgendaBarbero["vista"]) {
    const query = new URLSearchParams({ vista });
    if (fecha) query.set("fecha", fecha);
    if (barbero) query.set("barbero", barbero);
    return `${barbero === undefined ? "/barbero" : "/admin"}/agenda?${query}`;
  }
  const boton = "inline-flex min-h-10 items-center justify-center rounded-lg border border-neutral-300 px-3 text-sm font-medium dark:border-white/20";
  return <nav aria-label="Controles de la agenda" className="mb-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-4 dark:border-white/15">
    <div className="flex items-center gap-2">
      <Link aria-label="Período anterior" className={boton} to={enlace(dia.minus({ days: dias }).toISODate(), vista)}>‹</Link>
      <h2 className="text-sm font-semibold first-letter:uppercase sm:text-base">{periodo}</h2>
      <Link aria-label="Período siguiente" className={boton} to={enlace(dia.plus({ days: dias }).toISODate(), vista)}>›</Link>
    </div>
    <div className="flex items-center gap-1">
      <Link className={boton} to={enlace(null, vista)}>Hoy</Link>
      {(["dia", "semana"] as const).map((v) => <Link key={v} to={enlace(fecha, v)}
        aria-current={vista === v ? "page" : undefined}
        className={`${boton} ${vista === v ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900" : ""}`}>
        {v === "dia" ? "Día" : "Semana"}
      </Link>)}
    </div>
  </nav>;
}
