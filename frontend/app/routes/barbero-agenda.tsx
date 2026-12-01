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
import { PaginaAdmin } from "../components/pagina-admin";
import { CalendarioAgenda, ControlesAgenda } from "../components/calendario-agenda";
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
function rutasOperacion(barberoId?: string) {
  if (barberoId && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(barberoId)) {
    throw new Response("El barbero no está disponible.", { status: 404 });
  }
  return {
    api: barberoId ? `/barberos/${barberoId}` : "/barbero",
    formulario: barberoId ? `/admin/agenda/${barberoId}/operaciones` : "/barbero/agenda",
    agenda: barberoId ? "/admin/agenda" : "/barbero/agenda",
    barberoId,
  };
}
type RutasOperacion = ReturnType<typeof rutasOperacion>;

function urlAlta(fecha: string, vista: string, seleccion: Record<string, string> = {}, ruta = "/barbero/agenda") {
  return `${ruta}?${new URLSearchParams({ nueva: "1", fecha, vista, ...seleccion })}`;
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

function volverAgenda(rutas: RutasOperacion, params: URLSearchParams) {
  const filtros = filtrosAgenda(params);
  if (rutas.barberoId) filtros.set("barbero", rutas.barberoId);
  return `${rutas.agenda}?${filtros}`;
}

async function nombreDeAgenda(request: Request, barberoId?: string) {
  if (!barberoId) return null;
  const response = await api(request, "/barberos/opciones-agenda");
  if (!response.ok) throw new Response((await errorApi(response)).message, { status: response.status });
  const lista: { id: string; nombre: string }[] = await response.json();
  const barbero = lista.find(b => b.id === barberoId.toLowerCase());
  if (!barbero) throw new Response("El barbero no está disponible.", { status: 404 });
  return barbero.nombre;
}

async function cargarAtencion(request: Request, params: URLSearchParams, rutas: RutasOperacion) {
  const volver = volverAgenda(rutas, params);
  const filtros = filtrosAgenda(params);
  filtros.set("atencion", "1");
  const [nombreBarbero, response] = await Promise.all([
    nombreDeAgenda(request, rutas.barberoId), api(request, `${rutas.api}/atenciones/opciones`),
  ]);
  const contexto = { modo: "atencion" as const, volver, destino: `${rutas.formulario}?${filtros}`, nombreBarbero };
  if (!response.ok) {
    return data({ ...contexto, opciones: null, error: (await errorApi(response)).message }, { status: response.status });
  }
  return data({
    ...contexto, opciones: await response.json() as OpcionesAtencionSinReserva, solicitud: crypto.randomUUID(), error: null,
  });
}

async function cargarAlta(request: Request, params: URLSearchParams, rutas: RutasOperacion) {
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
    const response = await api(request, `${rutas.api}/reservas/opciones?${query}`);
    if (response.ok) opciones = await response.json() as OpcionesAltaBarbero;
    else aviso = (await errorApi(response)).message;
  } else if (q) {
    const response = await api(request, `${rutas.api}/reservas/clientes?${new URLSearchParams({ q })}`);
    if (response.ok) resultados = await response.json();
    else aviso = (await errorApi(response)).message;
  }
  return { modo: "alta" as const, fecha, vista, q, resultados, servicio, opciones, aviso,
    volver: volverAgenda(rutas, params), formulario: rutas.formulario };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const barberoId = params.barberoId;
  await requerirRol(request, barberoId ? "administrador" : "barbero");
  const rutas = rutasOperacion(barberoId);
  const filtros = new URL(request.url).searchParams;
  if (filtros.get("atencion") === "1") return cargarAtencion(request, filtros, rutas);
  if (filtros.get("nueva") === "1") {
    const [alta, nombreBarbero] = await Promise.all([cargarAlta(request, filtros, rutas), nombreDeAgenda(request, barberoId)]);
    return { ...alta, nombreBarbero };
  }
  if (barberoId) return redirect(volverAgenda(rutas, filtros));
  if (filtros.get("bloqueo") === "nuevo") {
    const volver = filtrosAgenda(filtros);
    const ahora = DateTime.now().setZone("America/Argentina/Buenos_Aires");
    const fecha = volver.get("fecha") ?? ahora.toISODate()!;
    const apertura = DateTime.fromISO(`${fecha}T08:00`, { zone: ahora.zone });
    const inicio = apertura > ahora ? apertura : ahora.plus({ minutes: 1 }).startOf("minute");
    return { modo: "bloqueo" as const, volver: `/barbero/agenda?${volver}`,
      inicio: inicio.toFormat("yyyy-MM-dd'T'HH:mm"), fin: inicio.plus({ hours: 1 }).toFormat("yyyy-MM-dd'T'HH:mm") };
  }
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

async function guardarAtencion(request: Request, params: URLSearchParams, form: FormData, rutas: RutasOperacion) {
  const campo = (k: string) => String(form.get(k) ?? "");
  const tipoCliente = campo("tipo_cliente");
  const tipoMomento = campo("tipo_momento");
  const response = await api(request, `${rutas.api}/atenciones`, {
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
  return redirect(`${volverAgenda(rutas, params)}&atencionCargada=1`, 303);
}

export async function action({ request, params: ruta }: Route.ActionArgs) {
  const barberoId = ruta.barberoId;
  await requerirRol(request, barberoId ? "administrador" : "barbero");
  const rutas = rutasOperacion(barberoId);
  const params = new URL(request.url).searchParams;
  const vista = params.get("vista") === "semana" ? "semana" : "dia";
  const form = await request.formData();
  if (params.get("atencion") === "1") return guardarAtencion(request, params, form, rutas);
  const campo = (k: string) => String(form.get(k) ?? "");
  const operacion = campo("operacion");
  if (barberoId && (params.get("nueva") !== "1" || operacion)) {
    throw new Response("Operación no válida.", { status: 400 });
  }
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
  const response = await api(request, `${rutas.api}/reservas`, {
    cliente, servicio, fecha, hora: campo("hora"),
    duracion_minutos: Number(campo("duracion_minutos")), precio_referencia: campo("precio_referencia")
  });
  if (!response.ok) {
    const { message } = await errorApi(response);
    return redirect(urlAlta(params.get("fecha") ?? fecha, vista, { cliente, servicio, aviso: message }, rutas.formulario), 303);
  }
  return redirect(`${volverAgenda(rutas, new URLSearchParams({ fecha, vista }))}&creada=1`, 303);
}

const boton = "inline-flex min-h-10 items-center justify-center rounded-lg border border-neutral-300 px-3 text-sm font-medium dark:border-white/20";
function Contenido({ agenda }: { agenda: AgendaBarbero }) {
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
    <ControlesAgenda fecha={agenda.fecha} vista={vista} />
    <BloqueosDelPeriodo bloqueos={agenda.bloqueos} />
    <CalendarioAgenda agenda={agenda} />
  </>;
}

export default function Agenda({ loaderData }: Route.ComponentProps) {
  if (loaderData.modo === "bloqueo") return <PaginaBarbero titulo="Bloquear agenda"
    descripcion="Elegí el período en el que no vas a recibir reservas.">
    <FormularioBloqueo {...loaderData} />
  </PaginaBarbero>;
  if (loaderData.modo === "alta") return <AltaReserva key={loaderData.formulario} datos={loaderData} />;
  if (loaderData.modo === "atencion") {
    const Pagina = loaderData.nombreBarbero ? PaginaAdmin : PaginaBarbero;
    return <Pagina titulo={tituloAtencion}
      descripcion={loaderData.nombreBarbero ? `Barbero: ${loaderData.nombreBarbero}` : "Cargá un servicio ya realizado y el importe que cobraste."}>
      <div className="max-w-xl space-y-6">
        <Link to={loaderData.volver} className={`inline-flex ${enlaceAuth}`}>Volver a la agenda</Link>
        {loaderData.opciones ? <FormularioAtencionSinReserva key={loaderData.destino} opciones={loaderData.opciones}
          nombreBarbero={loaderData.nombreBarbero} solicitud={loaderData.solicitud} destino={loaderData.destino} />
          : <p role="alert">{loaderData.error}</p>}
      </div>
    </Pagina>;
  }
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

function AltaReserva({ datos }: { datos: Awaited<ReturnType<typeof cargarAlta>> & { nombreBarbero: string | null } }) {
  const { fecha, vista, q, resultados, opciones, aviso } = datos;
  const enlace = (extra: Record<string, string> = {}) => urlAlta(fecha, vista, extra, datos.formulario);
  const Pagina = datos.nombreBarbero ? PaginaAdmin : PaginaBarbero;
  const servicio = opciones?.servicios.find(s => s.id === datos.servicio);
  const contexto = <>
    <input type="hidden" name="nueva" value="1" /><input type="hidden" name="vista" value={vista} />
    <input type="hidden" name="fecha" value={fecha} />
  </>;
  return <Pagina titulo="Crear reserva" descripcion={datos.nombreBarbero ? `Barbero: ${datos.nombreBarbero}` : "Reservá un turno en tu agenda para un cliente con cuenta activa."}>
    <div className="max-w-xl space-y-5">
      <Link to={datos.volver} className={enlaceAuth}>Volver a la agenda</Link>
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
        </> : <p role="status">No se encontró un cliente con cuenta activa. {datos.nombreBarbero
          ? <Link className={enlaceAuth} to="/admin/usuarios">Ir a Usuarios</Link>
          : "Si no tiene cuenta, pedile al administrador que la cree."}</p> : null}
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
        </Form> : <p>El barbero no tiene servicios activos asignados.</p> : <>
          <p className="flex flex-wrap justify-between gap-2"><span>{servicio.nombre} · {servicio.duracion_minutos} min</span>
            <Link className={enlaceAuth} to={enlace({ cliente: opciones.cliente.id })}>Cambiar servicio</Link></p>
          <HorarioAlta key={`${opciones.cliente.id}:${servicio.id}:${aviso}:${servicio.precio_referencia}:${servicio.duracion_minutos}`} opciones={opciones} servicio={servicio} fechaAgenda={fecha} nombreBarbero={datos.nombreBarbero} />
        </>}
      </>}
    </div>
  </Pagina>;
}

function HorarioAlta({ opciones, servicio, fechaAgenda, nombreBarbero }: {
  opciones: OpcionesAltaBarbero; servicio: OpcionesAltaBarbero["servicios"][number]; fechaAgenda: string; nombreBarbero: string | null;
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
    ...(nombreBarbero ? [{ etiqueta: "Barbero", valor: nombreBarbero }] : []),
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
