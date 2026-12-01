import { DateTime } from "luxon";
import { data, Link, replace, useNavigate } from "react-router";
import { botonPrincipal } from "../components/pagina-auth";
import type { Route } from "./+types/admin-agenda";
import { CalendarioAgenda, ControlesAgenda } from "../components/calendario-agenda";
import { PaginaAdmin } from "../components/pagina-admin";
import { api, errorApi, type AgendaBarbero } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";

export function meta() { return [{ title: "Agenda de administración — BarberOs" }]; }
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });

export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "administrador");
  const params = new URL(request.url).searchParams;
  const hoy = DateTime.now().setZone("America/Argentina/Buenos_Aires").toISODate()!;
  const fecha = params.get("fecha") || hoy;
  const vista: AgendaBarbero["vista"] = params.get("vista") === "semana" ? "semana" : "dia";
  const barbero = params.get("barbero") ?? "";
  if (barbero && (!params.get("fecha") || params.get("vista") !== vista)) {
    params.delete("_routes");
    params.set("fecha", fecha);
    params.set("vista", vista);
    throw replace(`/admin/agenda?${params}`);
  }
  const consulta = new URLSearchParams({ fecha, vista });
  const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= "0001-01-01" && DateTime.fromISO(fecha).isValid;
  const idValido = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(barbero);
  const [opciones, respuesta] = await Promise.all([
    api(request, "/barberos/opciones-agenda"),
    idValido && fechaValida ? api(request, `/barberos/${barbero}/agenda?${consulta}`) : null,
  ]);
  const barberos: { id: string; nombre: string }[] = opciones.ok ? await opciones.json() : [];
  const contexto = { barberos, barbero, fecha: fechaValida ? fecha : hoy, vista };
  const fallo = (mensaje: string, status: number) => data({ ...contexto, agenda: null, mensaje, error: true }, { status });
  if (!opciones.ok) return fallo((await errorApi(opciones)).message, opciones.status);
  if (!fechaValida) return fallo("Elegí una fecha válida.", 400);
  if (barbero && !idValido) return fallo("El barbero no está disponible.", 404);
  if (respuesta && !respuesta.ok) return fallo((await errorApi(respuesta)).message, respuesta.status);
  const agenda: AgendaBarbero | null = respuesta ? await respuesta.json() : null;
  const avisos = {
    creada: "La reserva quedó confirmada.",
    cancelada: "La reserva fue cancelada. El horario quedó disponible.",
    ausente: "La reserva fue marcada como ausente. El horario sigue ocupado.",
    reprogramada: "La reserva fue reprogramada.",
    atencionCargada: "Atención y cobro registrados.",
  };
  const mensaje = Object.entries(avisos).find(([clave]) => params.get(clave) === "1")?.[1];
  return { ...contexto, agenda, mensaje, error: false };
}

export default function AgendaAdmin({ loaderData }: Route.ComponentProps) {
  const { barberos, barbero, fecha, vista, agenda, mensaje, error } = loaderData;
  const navegar = useNavigate();
  const operaciones = `/admin/agenda/${barbero}/operaciones?${new URLSearchParams({ fecha, vista })}`;
  function elegirBarbero(id: string) {
    const query = new URLSearchParams({ fecha, vista });
    if (id) query.set("barbero", id);
    navegar(`/admin/agenda?${query}`);
  }
  return <PaginaAdmin titulo="Agenda">
    <label className="mb-5 block max-w-sm text-sm font-medium">Barbero
      <select value={barbero} onChange={e => elegirBarbero(e.target.value)}
        className="mt-2 block min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base dark:border-white/20 dark:bg-gray-950">
        <option value="">Sin selección</option>
        {barbero && !barberos.some(b => b.id === barbero) && <option value={barbero} disabled>Barbero no disponible</option>}
        {barberos.map(b => <option key={b.id} value={b.id}>{b.nombre}</option>)}
      </select>
    </label>
    {agenda && <div className="mb-5 grid gap-2 sm:flex">
      <Link to={`${operaciones}&nueva=1`} className={botonPrincipal + " sm:!w-auto"}>Crear reserva</Link>
      <Link to={`${operaciones}&atencion=1`} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-neutral-300 px-4 text-sm font-medium dark:border-white/20">
        Registrar atención sin reserva
      </Link>
    </div>}
    <ControlesAgenda fecha={fecha} vista={vista} barbero={barbero} />
    {mensaje && <p role={error ? "alert" : "status"} className="mb-4">{mensaje}</p>}
    {agenda ? <CalendarioAgenda key={barbero} agenda={agenda} rutaReservas={`/admin/agenda/${barbero}/reservas`} />
      : !error && <p className="border-t border-neutral-200 py-8 text-sm dark:border-white/15">
        {barberos.length ? "Elegí un barbero para ver su agenda." : "No hay barberos activos para consultar."}
      </p>}
  </PaginaAdmin>;
}
