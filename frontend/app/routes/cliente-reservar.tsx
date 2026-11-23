import { useEffect, useRef, useState } from "react";
import { data, Form, Link, redirect, useNavigation, useRevalidator } from "react-router";
import type { Route } from "./+types/cliente-reservar";
import { api, errorApi, type ComprobanteReserva, type OpcionesReserva, type OpcionesReprogramacion } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { botonPrincipal, enlaceAuth } from "../components/pagina-auth";
import {
  AccionesReserva, CamposSeleccion, fechaReserva, FlujoReserva, pasosReserva, precioReserva,
  ResumenReserva, seleccionVacia, urlReserva, CamposReprogramacion, type ContextoReprogramacion, type PasoReserva, type SeleccionReserva,
} from "../components/flujo-reserva";

export function meta({ loaderData: datos }: Route.MetaArgs) {
  return [{ title: `${datos?.contexto.reprogramar ? "Reprogramar reserva" : "Reservar turno"} — BarberOs` }];
}
export const headers: Route.HeadersFunction = () => ({ "Cache-Control": "no-store" });

function contextoReserva(params: URLSearchParams): ContextoReprogramacion {
  const pagina = params.get("pagina") ?? "1";
  return {
    reprogramar: params.get("reprogramar") ?? "",
    pagina: /^[1-9]\d*$/.test(pagina) && Number(pagina) <= 2147483647 ? pagina : "1",
  };
}
const urlDetalle = (contexto: ContextoReprogramacion) =>
  `/cliente/historial/${encodeURIComponent(contexto.reprogramar)}?${new URLSearchParams({ pagina: contexto.pagina })}`;

export async function loader({ request }: Route.LoaderArgs) {
  const usuario = await requerirRol(request, "cliente");
  const params = new URL(request.url).searchParams;
  const contexto = contextoReserva(params);
  const enlace = (paso: PasoReserva, seleccion: Partial<SeleccionReserva> = {}, aviso = "") => urlReserva(paso, seleccion, aviso, contexto);
  const base = { contexto, actual: null as OpcionesReprogramacion["reserva"] | null };
  const paso = pasosReserva.find((p) => p === params.get("paso")) ?? "servicio";
  if (contexto.reprogramar && paso === "resultado") throw redirect(urlDetalle(contexto));
  const seleccion: SeleccionReserva = {
    servicio: params.get("servicio") ?? "", barbero: params.get("barbero") ?? "",
    fecha: params.get("fecha") ?? "", hora: params.get("hora") ?? "",
  };
  // El comprobante no depende del catálogo ni de que el turno siga libre.
  if (paso === "resultado") {
    const id = params.get("reserva");
    if (!id) throw redirect(enlace("servicio"));
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return data({
        ...base, usuario, paso, seleccion, opciones: null, reserva: null,
        error: "El identificador de reserva no es válido.", aviso: "",
      }, { status: 400 });
    }
    const response = await api(request, `/reservas/${encodeURIComponent(id)}`);
    const reserva = response.ok ? (await response.json() as { reserva: ComprobanteReserva }).reserva : null;
    return data({
      ...base, usuario, paso, seleccion, opciones: null, reserva,
      error: response.ok ? "" : (await errorApi(response)).message, aviso: "",
    }, { status: response.status });
  }
  const query = new URLSearchParams();
  if (seleccion.servicio) query.set("servicio", seleccion.servicio);
  if (seleccion.barbero) query.set("barbero", seleccion.barbero);
  const rutaOpciones = contexto.reprogramar ? `/reservas/${encodeURIComponent(contexto.reprogramar)}/opciones` : "/reservas/opciones";
  const response = await api(request, `${rutaOpciones}?${query}`);
  if (!response.ok) {
    if (!contexto.reprogramar && [400, 409].includes(response.status)) {
      const error = await errorApi(response);
      throw redirect(enlace("servicio", {}, error.message));
    }
    return data({ ...base, usuario, paso, seleccion, opciones: null, reserva: null, error: (await errorApi(response)).message, aviso: "" }, { status: response.status });
  }
  const opciones = await response.json() as OpcionesReserva;
  const reprogramacion = contexto.reprogramar ? opciones as OpcionesReprogramacion : null;
  if (reprogramacion) {
    seleccion.servicio = reprogramacion.seleccion.servicio;
    seleccion.barbero = reprogramacion.seleccion.barbero;
    if (!params.has("paso")) {
      seleccion.fecha = reprogramacion.reserva.fecha;
      seleccion.hora = reprogramacion.reserva.hora_inicio;
    }
  }
  if (paso !== "servicio" && !seleccion.servicio) throw redirect(enlace("servicio", {}, "El servicio ya no está disponible. Elegí otro."));
  if (["horario", "revision"].includes(paso) && !seleccion.barbero) {
    throw redirect(enlace("barbero", { servicio: seleccion.servicio, fecha: seleccion.fecha, hora: seleccion.hora }, "Elegí un barbero habilitado para este servicio."));
  }
  const dia = opciones.dias.find((d) => d.fecha === seleccion.fecha);
  const hora = dia?.horas.find((h) => h.inicio === seleccion.hora);
  if (paso === "revision" && !hora) {
    throw redirect(enlace("horario", { ...seleccion, hora: "" }, "Elegí una fecha y un horario futuro para continuar."));
  }
  // Si debe elegir otro barbero, conservar la fecha candidata hasta poder validarla con él.
  if (!reprogramacion || seleccion.barbero) {
    if (!dia) { seleccion.fecha = ""; seleccion.hora = ""; }
    else if (!hora) seleccion.hora = "";
  }
  return data({ ...base, actual: reprogramacion?.reserva ?? null, usuario, paso, seleccion, opciones, reserva: null, error: "", aviso: params.get("aviso")?.slice(0, 250) ?? "" });
}

export async function action({ request }: Route.ActionArgs) {
  await requerirRol(request, "cliente");
  const form = await request.formData();
  const texto = (nombre: string) => typeof form.get(nombre) === "string" ? String(form.get(nombre)) : "";
  const contexto = contextoReserva(new URLSearchParams({ reprogramar: texto("reprogramar"), pagina: texto("pagina") }));
  const seleccion = { servicio: texto("servicio"), barbero: texto("barbero"), fecha: texto("fecha"), hora: texto("hora") };
  const response = await api(request, contexto.reprogramar ? `/reservas/${encodeURIComponent(contexto.reprogramar)}/reprogramar` : "/reservas", {
    ...seleccion, precio_referencia: texto("precio_referencia"), duracion_minutos: Number(texto("duracion_minutos")),
    ...(contexto.reprogramar ? { revision: texto("revision") } : {}),
  });
  if (!response.ok) {
    const error = await errorApi(response);
    if ([400, 409].includes(response.status)) {
      throw redirect(urlReserva("horario", seleccion, error.message, contexto));
    }
    return data({ error: error.message }, { status: response.status });
  }
  const { id } = await response.json() as { id: string };
  if (contexto.reprogramar) return redirect(`${urlDetalle(contexto)}&reprogramada=1`, 303);
  return redirect(`/cliente/reservar?${new URLSearchParams({ paso: "resultado", reserva: id })}`, 303);
}

const titulos: Record<PasoReserva, string> = {
  servicio: "Elegí tu servicio.", barbero: "Elegí tu barbero.", horario: "Elegí fecha y hora.",
  revision: "Revisá tu selección.", resultado: "Comprobante de reserva.",
};
const opcion = "flex cursor-pointer items-center gap-4 border-b border-neutral-200 px-2 py-5 has-checked:bg-blue-50 has-checked:text-blue-900 dark:border-white/10 dark:has-checked:bg-blue-950/40 dark:has-checked:text-blue-100";
const radio = "h-5 w-5 shrink-0 accent-blue-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 dark:accent-blue-400 dark:focus-visible:outline-blue-400";

export default function Reservar({ loaderData, actionData }: Route.ComponentProps) {
  const { paso, seleccion, opciones, reserva, error, aviso, usuario, contexto, actual } = loaderData;
  const revalidator = useRevalidator();
  return <FlujoReserva paso={paso} titulo={contexto.reprogramar ? `Reprogramar · ${titulos[paso]}` : titulos[paso]}
    reprogramando={Boolean(contexto.reprogramar)} volver={contexto.reprogramar ? urlDetalle(contexto) : undefined}>
    {error ? <div role="alert" className="space-y-5">
      <p>{error}</p>
      <button type="button" disabled={revalidator.state !== "idle"} className={botonPrincipal} onClick={() => revalidator.revalidate()}>
        {revalidator.state !== "idle" ? "Reintentando…" : "Reintentar"}
      </button>
      <Link to={contexto.reprogramar ? urlDetalle(contexto) : urlReserva("servicio")} className={`inline-block ${enlaceAuth}`}>
        {contexto.reprogramar ? "Volver al detalle" : "Volver al inicio de la reserva"}
      </Link>
    </div> : reserva ? <Comprobante reserva={reserva} /> : opciones ? <>
      {actionData?.error ? <p role="alert" className="mb-6 text-sm text-red-700 dark:text-red-400">{actionData.error}</p> : null}
      {aviso ? <p role="alert" className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm dark:border-blue-400/25 dark:bg-blue-950/30">{aviso}</p> : null}
      <Paso key={`${paso}:${seleccion.servicio}:${seleccion.barbero}:${seleccion.fecha}:${seleccion.hora}`}
        paso={paso} seleccion={seleccion} opciones={opciones} cliente={usuario.nombre ?? usuario.email} contexto={contexto} actual={actual} />
    </> : null}
  </FlujoReserva>;
}

function Paso({ paso, seleccion, opciones, cliente, contexto, actual }: {
  paso: PasoReserva; seleccion: SeleccionReserva; opciones: OpcionesReserva; cliente: string;
  contexto: ContextoReprogramacion; actual: OpcionesReprogramacion["reserva"] | null;
}) {
  const enlace = (paso: PasoReserva, seleccion: Partial<SeleccionReserva> = {}) => urlReserva(paso, seleccion, "", contexto);
  const pendiente = useNavigation().state !== "idle";
  const [elegido, setElegido] = useState(paso === "servicio" ? seleccion.servicio : paso === "barbero" ? seleccion.barbero : seleccion.hora);
  const servicio = opciones.servicios.find((s) => s.id === seleccion.servicio);
  const barbero = opciones.barberos.find((b) => b.id === seleccion.barbero);
  const dia = opciones.dias.find((d) => d.fecha === seleccion.fecha);
  const hora = dia?.horas.find((h) => h.inicio === seleccion.hora);
  const encabezadoHorarios = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (paso === "horario" && seleccion.fecha) encabezadoHorarios.current?.focus();
  }, [paso, seleccion.fecha]);
  const boton = (texto = "Continuar", habilitado = Boolean(elegido)) => <button type="submit" disabled={pendiente || !habilitado} className={botonPrincipal}>{texto}</button>;
  const resumenPrevio = servicio ? <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 text-sm dark:border-white/10">
    <p className="min-w-0 break-words">{servicio.nombre} · {servicio.duracion_minutos} min{barbero ? ` · ${barbero.nombre}` : ""}</p>
    <Link to={enlace("servicio", seleccion)} className={enlaceAuth}>Cambiar servicio</Link>
  </div> : null;

  if (paso === "servicio") return opciones.servicios.length ? <Form method="get">
    <CamposReprogramacion contexto={contexto} />
    <input type="hidden" name="paso" value="barbero" />
    <CamposSeleccion seleccion={actual || elegido === seleccion.servicio ? { barbero: seleccion.barbero, fecha: seleccion.fecha, hora: seleccion.hora } : {}} />
    <fieldset>
      <legend className="mb-2 text-sm text-neutral-600 dark:text-neutral-400">Seleccioná un servicio. Los precios son de referencia.</legend>
      {opciones.servicios.map((s) => <label key={s.id} className={opcion}>
        <input className={radio} type="radio" name="servicio" value={s.id} required checked={elegido === s.id} onChange={() => setElegido(s.id)} />
        <span className="min-w-0 flex-1"><span className="block break-words font-medium">{s.nombre}</span><span className="mt-1 block text-sm text-neutral-500 dark:text-neutral-400">{s.duracion_minutos} min</span></span>
        <span className="shrink-0 text-sm font-medium">{precioReserva(s.precio_referencia)}</span>
      </label>)}
    </fieldset>
    <AccionesReserva volver={actual ? urlDetalle(contexto) : "/cliente"}>{boton()}</AccionesReserva>
  </Form> : <EstadoVacio texto="No hay servicios disponibles en este momento." enlace={actual ? urlDetalle(contexto) : "/cliente"} accion={actual ? "Volver al detalle" : "Volver al panel"} />;

  if (paso === "barbero") return <>
    {resumenPrevio}
    {opciones.barberos.length ? <Form method="get">
      <CamposReprogramacion contexto={contexto} />
      <input type="hidden" name="paso" value="horario" />
      <CamposSeleccion seleccion={{ servicio: seleccion.servicio, ...(actual || elegido === seleccion.barbero ? { fecha: seleccion.fecha, hora: seleccion.hora } : {}) }} />
      <fieldset>
        <legend className="mb-2 text-sm text-neutral-600 dark:text-neutral-400">Barberos habilitados para este servicio.</legend>
        {opciones.barberos.map((b) => <label key={b.id} className={opcion}>
          <input className={radio} type="radio" name="barbero" value={b.id} required checked={elegido === b.id} onChange={() => setElegido(b.id)} />
          <span className="break-words font-medium">{b.nombre}</span>
        </label>)}
      </fieldset>
      <AccionesReserva volver={enlace("servicio", seleccion)}>{boton()}</AccionesReserva>
    </Form> : <EstadoVacio texto="No hay barberos habilitados para este servicio." enlace={enlace("servicio", seleccion)} accion="Elegir otro servicio" />}
  </>;

  if (paso === "horario") return <>
    {resumenPrevio}
    <p className="mb-6 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
      Horarios de Buenos Aires, según la jornada del barbero y los turnos disponibles para ambos.
    </p>
    <Form method="get">
      <CamposReprogramacion contexto={contexto} />
      <input type="hidden" name="paso" value="horario" />
      <CamposSeleccion seleccion={{ servicio: seleccion.servicio, barbero: seleccion.barbero }} />
      <fieldset>
        <legend className="mb-3 font-medium">1. Elegí el día</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {opciones.dias.map((d) => <button key={d.fecha} type="submit" name="fecha" value={d.fecha} aria-pressed={d.fecha === seleccion.fecha}
            className="min-h-20 rounded-xl border border-neutral-300 px-3 py-3 text-left text-sm hover:border-blue-700 aria-pressed:border-blue-700 aria-pressed:bg-blue-50 aria-pressed:text-blue-900 dark:border-white/20 dark:hover:border-blue-400 dark:aria-pressed:border-blue-400 dark:aria-pressed:bg-blue-950/40 dark:aria-pressed:text-blue-100">
            <span className="block font-medium">{d.fecha === opciones.hoy ? "Hoy · " : ""}{fechaReserva(d.fecha, true)}</span>
            <span className="mt-2 block text-xs text-neutral-500 dark:text-neutral-400">{d.horas.length ? `${d.horas.length} horarios` : "Sin horarios"}</span>
          </button>)}
        </div>
      </fieldset>
    </Form>
    {dia ? <section className="mt-8" aria-label="Horarios del día">
      <h2 ref={encabezadoHorarios} tabIndex={-1} className="mb-4 text-lg font-medium outline-none">Horarios para {fechaReserva(dia.fecha, true)}</h2>
      {dia.horas.length ? <Form method="get">
        <CamposReprogramacion contexto={contexto} />
        <input type="hidden" name="paso" value="revision" />
        <CamposSeleccion seleccion={{ servicio: seleccion.servicio, barbero: seleccion.barbero, fecha: seleccion.fecha }} />
        <fieldset>
          <legend className="mb-3 font-medium">2. Elegí la hora de inicio</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {dia.horas.map((h) => <label key={h.inicio} className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-neutral-300 px-2 py-3 text-sm has-checked:border-blue-700 has-checked:bg-blue-50 has-checked:text-blue-900 dark:border-white/20 dark:has-checked:border-blue-400 dark:has-checked:bg-blue-950/40 dark:has-checked:text-blue-100">
              <input className={radio} type="radio" name="hora" value={h.inicio} required checked={elegido === h.inicio} onChange={() => setElegido(h.inicio)} />
              <span className="tabular-nums">{h.inicio}</span>
            </label>)}
          </div>
        </fieldset>
        <AccionesReserva volver={enlace("barbero", seleccion)}>{boton("Revisar selección")}</AccionesReserva>
      </Form> : <EstadoVacio texto="Sin horarios para este día. Elegí otra fecha o cambiá de barbero." enlace={enlace("barbero", seleccion)} accion="Cambiar barbero" />}
    </section> : <div className="mt-8">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">Elegí una fecha para ver sus horarios.</p>
      <Link to={enlace("barbero", seleccion)} className={`mt-6 inline-block text-sm ${enlaceAuth}`}>Volver a barberos</Link>
    </div>}
  </>;

  const filas = [
    { etiqueta: "Servicio", valor: servicio!.nombre, editar: enlace("servicio", seleccion) },
    { etiqueta: "Duración estimada", valor: `${servicio!.duracion_minutos} minutos` },
    { etiqueta: "Barbero", valor: barbero!.nombre, editar: enlace("barbero", seleccion) },
    { etiqueta: "Fecha", valor: fechaReserva(seleccion.fecha), editar: enlace("horario", seleccion) },
    { etiqueta: "Horario", valor: `${hora!.inicio} a ${hora!.fin} · Buenos Aires`, editar: enlace("horario", seleccion) },
    { etiqueta: "Precio de referencia", valor: precioReserva(servicio!.precio_referencia) },
    { etiqueta: "Cliente", valor: cliente },
  ];
  if (paso === "revision") return <>
    {actual ? <section aria-label="Reserva actual" className="mb-8">
      <h2 className="mb-3 text-lg font-medium">Turno actual</h2>
      <ResumenReserva filas={[
        { etiqueta: "Servicio y duración", valor: `${actual.servicio} · ${actual.duracion_minutos} minutos` },
        { etiqueta: "Barbero", valor: actual.barbero },
        { etiqueta: "Fecha y horario", valor: `${fechaReserva(actual.fecha)} · ${actual.hora_inicio} a ${actual.hora_fin}` },
        { etiqueta: "Precio de referencia", valor: precioReserva(actual.precio_referencia) },
      ]} />
    </section> : null}
    {actual ? <>
      <h2 className="mb-3 text-lg font-medium">Nuevo turno</h2>
      <p className="mb-4 text-sm text-neutral-600 dark:text-neutral-400">Si mantenés el servicio, se conservan su precio y duración originales. Si lo cambiás, se usan los valores vigentes.</p>
    </> : null}
    <ResumenReserva filas={filas} />
    <Form method="post">
      <CamposReprogramacion contexto={contexto} />
      {actual ? <input type="hidden" name="revision" value={actual.revision} /> : null}
      <CamposSeleccion seleccion={seleccion} />
      <input type="hidden" name="precio_referencia" value={servicio!.precio_referencia} />
      <input type="hidden" name="duracion_minutos" value={servicio!.duracion_minutos} />
      <AccionesReserva volver={enlace("horario", seleccion)}>{boton(pendiente ? "Confirmando…" : actual ? "Confirmar reprogramación" : "Confirmar reserva", true)}</AccionesReserva>
    </Form>
  </>;
  return null;
}

function Comprobante({ reserva }: { reserva: ComprobanteReserva }) {
  const estados = { confirmada: "Confirmada", cancelada: "Cancelada", atendida: "Atendida", ausente: "Ausente" };
  return <>
    <p role="status" className="mb-6 text-lg font-medium">
      {reserva.estado === "confirmada" ? "Tu reserva está confirmada." : `Estado de la reserva: ${estados[reserva.estado]}.`}
    </p>
    <ResumenReserva filas={[
      { etiqueta: "Número de reserva", valor: reserva.id },
      { etiqueta: "Servicio", valor: reserva.servicio },
      { etiqueta: "Duración estimada", valor: `${reserva.duracion_minutos} minutos` },
      { etiqueta: "Barbero", valor: reserva.barbero },
      { etiqueta: "Fecha", valor: fechaReserva(reserva.fecha) },
      { etiqueta: "Horario", valor: `${reserva.hora_inicio} a ${reserva.hora_fin} · Buenos Aires` },
      { etiqueta: "Precio de referencia al reservar", valor: precioReserva(reserva.precio_referencia) },
      { etiqueta: "Cliente", valor: reserva.cliente },
    ]} />
    <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-400">El precio es orientativo; el importe final se define al atenderte.</p>
    <div className="mt-8 space-y-5">
      <Link to="/cliente" className={botonPrincipal}>Volver al panel</Link>
      <Link to={urlReserva("servicio", seleccionVacia)} className={`block text-center text-sm ${enlaceAuth}`}>Iniciar otra reserva</Link>
    </div>
  </>;
}

function EstadoVacio({ texto, enlace, accion }: { texto: string; enlace: string; accion: string }) {
  return <div className="border-y border-neutral-200 py-8 dark:border-white/10">
    <p className="leading-relaxed text-neutral-600 dark:text-neutral-400">{texto}</p>
    <Link to={enlace} className={`mt-5 inline-block text-sm ${enlaceAuth}`}>{accion}</Link>
  </div>;
}
