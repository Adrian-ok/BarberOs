import { DateTime } from "luxon";
import { useState } from "react";
import { data, Form, Link, redirect, replace, useNavigation } from "react-router";
import type { Route } from "./+types/barbero-agenda";
import {
  api, errorApi, type AgendaBarbero, type AvisoReservasAtencion, type ClienteParaReserva,
  type OpcionesAltaBarbero, type OpcionesAtencionSinReserva,
  type PreviaBloqueo,
} from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaBarbero } from "../components/pagina-barbero";
import { CalendarioAgenda } from "../components/calendario-agenda";
import { fechaReserva, precioReserva, ResumenReserva } from "../components/flujo-reserva";
import { botonPrincipal, enlaceAuth } from "../components/pagina-auth";
import { FormularioAtencionSinReserva } from "../components/formulario-atencion";
import { BloqueosDelPeriodo, FormularioBloqueo } from "../components/formulario-bloqueo";

const tituloAtencion = "Registrar atención sin reserva";
interface RespuestaAgenda {
  error?: Awaited<ReturnType<typeof errorApi>>;
  aviso?: AvisoReservasAtencion;
  previa?: PreviaBloqueo;
}
export function meta({ loaderData }: Route.MetaArgs) {
  const titulo = loaderData?.modo === "bloqueo" ? "Bloquear agenda" : loaderData?.modo === "atencion" ? tituloAtencion : loaderData?.modo === "alta" ? "Crear reserva" : "Mi agenda";
  return [{ title: `${titulo} — BarberOs` }];
}
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });
const url = (fecha: string, vista: AgendaBarbero["vista"]) => `/barbero/agenda?fecha=${fecha}&vista=${vista}`;
function urlAlta(fecha: string, vista: string, seleccion: Record<string, string> = {}) {
  return `/barbero/agenda?${new URLSearchParams({ nueva: "1", fecha, vista, ...seleccion })}`;
}

function filtrosAgenda(params: URLSearchParams) {
  const fecha = params.get("fecha") ?? "";
  const vista = params.get("vista") === "semana" ? "semana" : "dia";
  const filtros = new URLSearchParams({ vista });
  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= "0001-01-01" && DateTime.fromISO(fecha).isValid) {
    filtros.set("fecha", fecha);
  }
  return filtros;
}

async function cargarAtencion(request: Request, params: URLSearchParams) {
  const filtros = filtrosAgenda(params);
  const volver = `/barbero/agenda?${filtros}`;
  filtros.set("atencion", "1");
  const contexto = { modo: "atencion" as const, volver, destino: `/barbero/agenda?${filtros}` };
  const response = await api(request, "/barbero/atenciones/opciones");
  if (!response.ok) {
    return data({ ...contexto, opciones: null, error: (await errorApi(response)).message }, { status: response.status });
  }
  return data({
    ...contexto, opciones: await response.json() as OpcionesAtencionSinReserva, solicitud: crypto.randomUUID(), error: null,
  });
}

async function cargarAlta(request: Request, params: URLSearchParams) {
  const q = params.get("q")?.trim() ?? "";
  const cliente = params.get("cliente") ?? "";
  const servicio = params.get("servicio") ?? "";
  const vista = params.get("vista") === "semana" ? "semana" : "dia";
  const fecha = params.get("fecha") ?? "";
  let resultados: { clientes: ClienteParaReserva[]; hayMas: boolean } | null = null;
  let opciones: OpcionesAltaBarbero | null = null;
  let aviso = params.get("aviso")?.slice(0, 250) ?? "";
  if (cliente) {
    const query = new URLSearchParams({ cliente, ...(servicio ? { servicio } : {}) });
    const response = await api(request, `/barbero/reservas/opciones?${query}`);
    if (response.ok) opciones = await response.json() as OpcionesAltaBarbero;
    else aviso = (await errorApi(response)).message;
  } else if (q) {
    const response = await api(request, `/barbero/reservas/clientes?${new URLSearchParams({ q })}`);
    if (response.ok) resultados = await response.json();
    else aviso = (await errorApi(response)).message;
  }
  return { modo: "alta" as const, fecha, vista, q, resultados, servicio, opciones, aviso };
}

export async function loader({ request }: Route.LoaderArgs) {
  await requerirRol(request, "barbero");
  const filtros = new URL(request.url).searchParams;
  if (filtros.get("bloqueo") === "nuevo") {
    const volver = filtrosAgenda(filtros);
    const ahora = DateTime.now().setZone("America/Argentina/Buenos_Aires");
    const fecha = volver.get("fecha") ?? ahora.toISODate()!;
    const apertura = DateTime.fromISO(`${fecha}T08:00`, { zone: ahora.zone });
    const inicio = apertura > ahora ? apertura : ahora.plus({ minutes: 1 }).startOf("minute");
    return { modo: "bloqueo" as const, volver: `/barbero/agenda?${volver}`,
      inicio: inicio.toFormat("yyyy-MM-dd'T'HH:mm"), fin: inicio.plus({ hours: 1 }).toFormat("yyyy-MM-dd'T'HH:mm") };
  }
  if (filtros.get("atencion") === "1") return cargarAtencion(request, filtros);
  if (filtros.get("nueva") === "1") return cargarAlta(request, filtros);
  const creada = filtros.get("creada") === "1";
  const cancelada = filtros.get("cancelada") === "1";
  const ausente = filtros.get("ausente") === "1";
  const atencionCargada = filtros.get("atencionCargada") === "1";
  const consulta = new URLSearchParams(filtros);
  const avisoBloqueo = consulta.get("bloqueo") === "creado" ? "Se bloqueó el período elegido."
    : consulta.get("bloqueo") === "levantado" ? "Se levantó el bloqueo. Las reservas canceladas no se reactivaron." : "";
  consulta.delete("bloqueo");
  consulta.delete("creada");
  consulta.delete("cancelada");
  consulta.delete("ausente");
  consulta.delete("atencionCargada");
  const response = await api(request, `/barbero/agenda?${consulta}`);
  const headers = { "Cache-Control": "no-store" };
  if (!response.ok) return data({ modo: "agenda" as const, agenda: null, error: (await errorApi(response)).message,
    creada, cancelada, ausente, atencionCargada },
    { status: response.status, headers });
  const agenda = await response.json() as AgendaBarbero;
  if (!filtros.has("fecha") || !filtros.has("vista")) {
    const destino = new URL(url(agenda.fecha, agenda.vista), request.url);
    if (cancelada) destino.searchParams.set("cancelada", "1");
    if (ausente) destino.searchParams.set("ausente", "1");
    if (creada) destino.searchParams.set("creada", "1");
    if (atencionCargada) destino.searchParams.set("atencionCargada", "1");
    throw replace(destino.pathname + destino.search, { headers });
  }
  return data({ modo: "agenda" as const, agenda, error: null, creada, cancelada, ausente, atencionCargada, avisoBloqueo }, { headers });
}

async function guardarAtencion(request: Request, params: URLSearchParams, form: FormData) {
  const campo = (k: string) => String(form.get(k) ?? "");
  const tipoCliente = campo("tipo_cliente");
  const tipoMomento = campo("tipo_momento");
  const response = await api(request, "/barbero/atenciones", {
    solicitud: campo("solicitud"),
    cliente: tipoCliente === "ocasional" ? { tipo: tipoCliente, nombre: campo("nombre"), telefono: campo("telefono") }
      : { tipo: tipoCliente, id: campo("cliente") },
    momento: tipoMomento === "anterior" ? { tipo: tipoMomento, fecha: campo("fecha"), hora: campo("hora") }
      : { tipo: tipoMomento },
    servicio: campo("servicio"), importe: campo("importe"), medio_pago: campo("medio_pago"),
    revision_aviso: campo("revision_aviso") || undefined,
  });
  if (!response.ok) {
    const conflicto: { aviso?: AvisoReservasAtencion } | null = response.status === 409
      ? await response.clone().json().catch(() => null) : null;
    return data<RespuestaAgenda>({ error: await errorApi(response), aviso: conflicto?.aviso }, { status: response.status });
  }
  const volver = filtrosAgenda(params);
  volver.set("atencionCargada", "1");
  return redirect(`/barbero/agenda?${volver}`, 303);
}

export async function action({ request }: Route.ActionArgs) {
  await requerirRol(request, "barbero");
  const params = new URL(request.url).searchParams;
  const vista = params.get("vista") === "semana" ? "semana" : "dia";
  const form = await request.formData();
  if (params.get("atencion") === "1") return guardarAtencion(request, params, form);
  const campo = (k: string) => String(form.get(k) ?? "");
  const operacion = campo("operacion");
  if (operacion === "levantar") {
    const response = await api(request, `/barbero/bloqueos/${encodeURIComponent(campo("id"))}/levantar`, {});
    if (!response.ok) return data<RespuestaAgenda>({ error: await errorApi(response) }, { status: response.status });
    return redirect(`/barbero/agenda?${filtrosAgenda(params)}&bloqueo=levantado`, 303);
  }
  if (operacion === "previsualizar" || operacion === "bloquear") {
    const confirmar = operacion === "bloquear";
    const inicio = campo("inicio"), fin = campo("fin");
    const response = await api(request, confirmar ? "/barbero/bloqueos" : "/barbero/bloqueos/vista-previa",
      { inicio, fin, ...(confirmar ? { revision: campo("revision") } : {}) });
    if (confirmar && response.ok) return redirect(`${url(inicio.slice(0, 10), vista)}&bloqueo=creado`, 303);
    const previa = (await response.clone().json().catch(() => null))?.previa as PreviaBloqueo | undefined;
    return data<RespuestaAgenda>({ previa, error: response.ok ? undefined : await errorApi(response) }, { status: response.status });
  }
  const cliente = campo("cliente"), servicio = campo("servicio"), fecha = campo("fecha");
  const response = await api(request, "/barbero/reservas", {
    cliente, servicio, fecha, hora: campo("hora"),
    duracion_minutos: Number(campo("duracion_minutos")), precio_referencia: campo("precio_referencia")
  });
  if (!response.ok) {
    const { message } = await errorApi(response);
    return redirect(urlAlta(params.get("fecha") ?? fecha, vista, { cliente, servicio, aviso: message }), 303);
  }
  return redirect(`${url(fecha, vista)}&creada=1`, 303);
}

const boton = "inline-flex min-h-10 items-center justify-center rounded-lg border border-neutral-300 px-3 text-sm font-medium dark:border-white/20";
function Contenido({ agenda }: { agenda: AgendaBarbero }) {
  const fecha = DateTime.fromISO(agenda.fecha).setLocale("es-AR");
  const desde = DateTime.fromISO(agenda.desde).setLocale("es-AR");
  const periodo = agenda.vista === "dia" ? fecha.toFormat("cccc d 'de' LLLL, yyyy")
    : `${desde.toFormat("d MMM")} – ${desde.plus({ days: 6 }).toFormat("d MMM yyyy")}`;
  const { turnos, vista } = agenda;
  return <>
    <div className="mb-4 grid gap-2 sm:flex sm:justify-end">
      <Link className={boton} to={`${url(agenda.fecha, vista)}&bloqueo=nuevo`}>Bloquear agenda</Link>
      <Link className={`${boton} min-h-11 text-center hover:bg-neutral-100 dark:hover:bg-white/10`}
        to={`${url(agenda.fecha, vista)}&atencion=1`}>{tituloAtencion}</Link>
      <Link className={botonPrincipal + " sm:!w-auto"} to={urlAlta(agenda.fecha, vista)}>Crear reserva</Link>
    </div>
    <dl className="mb-5 grid grid-cols-3 gap-2">
      {([["Reservas", turnos.length], ["Atendidas", turnos.filter(t => t.estado === "atendida").length],
      ["Pendientes", turnos.filter(t => t.estado === "confirmada").length]] as const).map(([nombre, valor]) =>
        <div key={nombre} className="rounded-lg bg-neutral-100 px-3 py-3 dark:bg-white/5">
          <dt className="text-xs text-neutral-600 sm:text-sm dark:text-neutral-300">{nombre}</dt>
          <dd className={`mt-1 text-xl font-semibold tabular-nums ${nombre === "Atendidas" ? "text-emerald-700 dark:text-emerald-400" : ""}`}>{valor}</dd>
        </div>)}
    </dl>
    <nav aria-label="Controles de la agenda" className="mb-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-4 dark:border-white/15">
      <div className="flex items-center gap-2">
        <Link aria-label="Período anterior" className={boton} to={url(fecha.minus({ days: agenda.dias }).toISODate()!, vista)}>‹</Link>
        <h2 className="text-sm font-semibold first-letter:uppercase sm:text-base">{periodo}</h2>
        <Link aria-label="Período siguiente" className={boton} to={url(fecha.plus({ days: agenda.dias }).toISODate()!, vista)}>›</Link>
      </div>
      <div className="flex items-center gap-1">
        <Link className={boton} to={`/barbero/agenda?vista=${vista}`}>Hoy</Link>
        {(["dia", "semana"] as const).map((v) => <Link key={v} to={url(agenda.fecha, v)}
          aria-current={vista === v ? "page" : undefined}
          className={`${boton} ${vista === v ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900" : ""}`}>
          {v === "dia" ? "Día" : "Semana"}
        </Link>)}
      </div>
    </nav>
    <BloqueosDelPeriodo bloqueos={agenda.bloqueos} />
    <CalendarioAgenda agenda={agenda} />
  </>;
}

export default function Agenda({ loaderData }: Route.ComponentProps) {
  if (loaderData.modo === "bloqueo") return <PaginaBarbero titulo="Bloquear agenda"
    descripcion="Elegí el período en el que no vas a recibir reservas.">
    <FormularioBloqueo {...loaderData} />
  </PaginaBarbero>;
  if (loaderData.modo === "alta") return <AltaReserva datos={loaderData} />;
  if (loaderData.modo === "atencion") return <PaginaBarbero titulo={tituloAtencion}
    descripcion="Cargá un servicio ya realizado y el importe que cobraste.">
    <div className="max-w-xl space-y-6">
      <Link to={loaderData.volver} className={`inline-flex ${enlaceAuth}`}>Volver a la agenda</Link>
      {loaderData.opciones ? <FormularioAtencionSinReserva opciones={loaderData.opciones}
        solicitud={loaderData.solicitud} destino={loaderData.destino} />
        : <p role="alert">{loaderData.error}</p>}
    </div>
  </PaginaBarbero>;
  return <PaginaBarbero titulo="Mi agenda">
    {"avisoBloqueo" in loaderData && loaderData.avisoBloqueo ? <p role="status" className="mb-4 rounded-xl bg-blue-50 p-4 text-sm dark:bg-blue-950/30">{loaderData.avisoBloqueo}</p> : null}
    {loaderData.creada ? <p role="status" className="mb-4 rounded-xl bg-blue-50 p-4 text-sm dark:bg-blue-950/30">La reserva quedó confirmada.</p> : null}
    {loaderData.atencionCargada ? <p role="status" className="mb-4 rounded-xl bg-blue-50 p-4 text-sm dark:bg-blue-950/30">Atención y cobro registrados.</p> : null}
    {loaderData.cancelada ? <p role="status" className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:border-blue-400/25 dark:bg-blue-950/30 dark:text-blue-200">
      La reserva fue cancelada. El horario quedó disponible.
    </p> : null}
    {loaderData.ausente ? <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/25 dark:bg-amber-950/30 dark:text-amber-200">
      La reserva fue marcada como ausente. El horario sigue ocupado.
    </p> : null}
    {loaderData.agenda ? <Contenido agenda={loaderData.agenda} /> :
      <div role="alert"><p>{loaderData.error}</p><Link to="/barbero/agenda" className="underline">Volver a la agenda de hoy</Link></div>}
  </PaginaBarbero>;
}

const campoAlta = "block min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 dark:border-white/20 dark:bg-gray-950";

function AltaReserva({ datos }: { datos: Awaited<ReturnType<typeof cargarAlta>> }) {
  const { fecha, vista, q, resultados, opciones, aviso } = datos;
  const enlace = (extra: Record<string, string> = {}) => urlAlta(fecha, vista, extra);
  const servicio = opciones?.servicios.find(s => s.id === datos.servicio);
  const contexto = <>
    <input type="hidden" name="nueva" value="1" /><input type="hidden" name="vista" value={vista} />
    <input type="hidden" name="fecha" value={fecha} />
  </>;
  return <PaginaBarbero titulo="Crear reserva" descripcion="Reservá un turno en tu agenda para un cliente con cuenta activa.">
    <div className="max-w-xl space-y-5">
      <Link to={`/barbero/agenda?${new URLSearchParams({ vista, ...(fecha ? { fecha } : {}) })}`} className={enlaceAuth}>Volver a la agenda</Link>
      {aviso ? <p role="alert" className="rounded-lg border border-amber-400 p-3 text-sm">{aviso}</p> : null}
      {!opciones ? <>
        <Form method="get" className="space-y-3">
          {contexto}
          <label className="block font-medium">Buscar cliente por nombre o correo electrónico
            <input className={`${campoAlta} mt-2`} type="search" name="q" defaultValue={q} minLength={2} maxLength={254} required />
          </label>
          <button className={boton}>Buscar cliente</button>
        </Form>
        {resultados ? resultados.clientes.length ? <>
          <p className="text-sm">Seleccioná el cliente.{resultados.hayMas ? " Hay más coincidencias; podés precisar la búsqueda." : ""}</p>
          <ul className="divide-y divide-neutral-200 dark:divide-white/15">{resultados.clientes.map(c =>
            <li key={c.id}><Link to={enlace({ cliente: c.id })} className="block py-3">
              <span className={enlaceAuth}>{c.nombre}</span> - <span className="break-all text-sm">{c.email}</span>
            </Link></li>)}</ul>
        </> : <p role="status">No se encontró un cliente con cuenta activa. Si no tiene cuenta, pedile al administrador que la cree.</p> : null}
      </> : <>
        <p className="flex flex-wrap justify-between gap-2 border-b border-neutral-200 pb-3">
          <span className="min-w-0"><strong>{opciones.cliente.nombre}</strong> · <span className="break-all">{opciones.cliente.email}</span></span>
          <Link className={enlaceAuth} to={enlace()}>Cambiar cliente</Link>
        </p>
        {!servicio ? opciones.servicios.length ? <Form method="get" className="space-y-3">
          {contexto}<input type="hidden" name="cliente" value={opciones.cliente.id} />
          {datos.servicio ? <p role="alert">El servicio ya no está disponible. Elegí otro.</p> : null}
          <label className="block font-medium">Servicio
            <select className={`${campoAlta} mt-2`} name="servicio" required defaultValue="">
              <option value="" disabled>Elegí un servicio</option>
              {opciones.servicios.map(s => <option key={s.id} value={s.id}>{s.nombre} · {s.duracion_minutos} min · {precioReserva(s.precio_referencia)}</option>)}
            </select>
          </label><button className={boton}>Ver horarios</button>
        </Form> : <p>No tenés servicios activos asignados.</p> : <>
          <p className="flex flex-wrap justify-between gap-2"><span>{servicio.nombre} · {servicio.duracion_minutos} min</span>
            <Link className={enlaceAuth} to={enlace({ cliente: opciones.cliente.id })}>Cambiar servicio</Link></p>
          <HorarioAlta key={`${opciones.cliente.id}:${servicio.id}:${aviso}`} opciones={opciones} servicio={servicio} fechaAgenda={fecha} />
        </>}
      </>}
    </div>
  </PaginaBarbero>;
}

function HorarioAlta({ opciones, servicio, fechaAgenda }: {
  opciones: OpcionesAltaBarbero; servicio: OpcionesAltaBarbero["servicios"][number]; fechaAgenda: string;
}) {
  const dias = opciones.dias.filter(d => d.horas.length);
  const [fecha, setFecha] = useState(dias.find(d => d.fecha === fechaAgenda)?.fecha ?? dias[0]?.fecha ?? "");
  const [hora, setHora] = useState("");
  const [revisar, setRevisar] = useState(false);
  const pendiente = useNavigation().state !== "idle";
  const dia = dias.find(d => d.fecha === fecha);
  const turno = dia?.horas.find(h => h.inicio === hora);
  if (!dias.length) return <p>No quedan horarios disponibles para este servicio en los próximos siete días.</p>;
  if (!revisar || !turno) return <form className="space-y-4" onSubmit={e => { e.preventDefault(); setRevisar(true); }}>
    <label className="block">Fecha<select className={campoAlta} value={fecha} onChange={e => { setFecha(e.target.value); setHora(""); }}>
      {dias.map(d => <option key={d.fecha} value={d.fecha}>{fechaReserva(d.fecha)}</option>)}
    </select></label>
    <label className="block">Horario<select className={campoAlta} value={hora} onChange={e => setHora(e.target.value)} required>
      <option value="" disabled>Elegí un horario</option>
      {dia?.horas.map(h => <option key={h.inicio} value={h.inicio}>{h.inicio} a {h.fin}</option>)}
    </select></label>
    <button className={botonPrincipal} disabled={!turno}>Revisar reserva</button>
  </form>;
  return <section className="space-y-4">
    <h2 className="text-lg font-semibold">Revisá la reserva</h2>
    <ResumenReserva filas={[{ etiqueta: "Cliente", valor: opciones.cliente.nombre }, { etiqueta: "Servicio", valor: servicio.nombre },
    { etiqueta: "Fecha y horario", valor: `${fechaReserva(fecha)} · ${hora} a ${turno.fin}` },
    { etiqueta: "Precio de referencia", valor: precioReserva(servicio.precio_referencia) }]} />
    <Form method="post" className="space-y-3">
      {Object.entries({
        cliente: opciones.cliente.id, servicio: servicio.id, fecha, hora, precio_referencia: servicio.precio_referencia,
        duracion_minutos: servicio.duracion_minutos
      }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="button" className={enlaceAuth} onClick={() => setRevisar(false)}>Cambiar horario</button>
      <button className={botonPrincipal} disabled={pendiente}>{pendiente ? "Confirmando…" : "Confirmar reserva"}</button>
    </Form>
  </section>;
}
