import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFetcher, useLocation, useRevalidator } from "react-router";
import type { action } from "../routes/barbero-reserva-detalle";
import type { action as guardarAgenda, loader as cargarAgenda } from "../routes/barbero-agenda";
import type { ClienteParaReserva, OpcionesAtencionSinReserva, ReservaBarbero, ServicioAtencion } from "../lib/api.server";
import { fechaReserva, precioReserva, ResumenReserva } from "./flujo-reserva";
import { Modal } from "./modal";
import { botonPrincipal, Campo, enlaceAuth } from "./pagina-auth";

const importeValido = /^(?:0|[1-9]\d{0,9})(?:[.,]\d{1,2})?$/;
const campo = "w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base focus:border-blue-700 focus:outline-2 focus:outline-blue-700 dark:border-white/20 dark:bg-gray-950 dark:focus:border-blue-400";
const mediosPago = [["efectivo", "Efectivo"], ["transferencia", "Transferencia"], ["tarjeta", "Tarjeta"]] as const;
const botonSecundario = "min-h-11 rounded-lg border border-neutral-300 px-4 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50 dark:border-white/20 dark:hover:bg-white/10";

function CampoImporte({ importe, onCambiar, disabled, error }: {
  importe: string; onCambiar: (importe: string) => void; disabled?: boolean; error?: string;
}) {
  return <Campo label="Importe cobrado ($)" name="importe" type="text" inputMode="decimal" autoComplete="off"
    value={importe} onChange={(event) => onCambiar(event.target.value)} disabled={disabled}
    required maxLength={13} pattern="(?:0|[1-9][0-9]{0,9})(?:[.,][0-9]{1,2})?" error={error}
    ayuda="Podés cobrar $0 por una cortesía. Usá hasta dos decimales, sin separador de miles." />;
}

function MedioPago({ inicial = "efectivo", disabled, error }: { inicial?: string; disabled?: boolean; error?: string }) {
  return <fieldset disabled={disabled}>
    <legend className="mb-2 text-sm font-medium">Medio de pago</legend>
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {mediosPago.map(([valor, texto]) =>
        <label key={valor} className="flex min-h-10 items-center gap-2 text-sm">
          <input type="radio" name="medio_pago" value={valor} defaultChecked={valor === inicial}
            required className="size-4 accent-blue-700" />
          {texto}
        </label>)}
    </div>
    {error ? <p className="text-sm text-red-700 dark:text-red-400">{error}</p> : null}
  </fieldset>;
}

export function FormularioAtencion({ reserva, servicios, onCerrar, onRevisar }: {
  reserva: ReservaBarbero; servicios: ServicioAtencion[]; onCerrar: () => void; onRevisar: () => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const { pathname, search } = useLocation();
  const [servicio, setServicio] = useState(reserva.servicio_reservado_id);
  const [importe, setImporte] = useState(reserva.precio_referencia);
  const [observacion, setObservacion] = useState("");
  const [puedeConfirmar, setPuedeConfirmar] = useState(() => Date.now() >= new Date(reserva.inicio).getTime());
  const errorRef = useRef<HTMLParagraphElement>(null);
  const pendiente = fetcher.state !== "idle";
  const error = fetcher.data?.error;
  const montoValido = importeValido.test(importe.trim());
  const monto = Number(importe.trim().replace(",", "."));
  const cambio = servicio !== reserva.servicio_reservado_id || (montoValido && monto !== Number(reserva.precio_referencia));
  const referencia = servicios.find((s) => s.id === servicio)?.precio_referencia ?? reserva.precio_referencia;

  useEffect(() => {
    const espera = new Date(reserva.inicio).getTime() - Date.now();
    if (espera <= 0) { setPuedeConfirmar(true); return; }
    const timer = window.setTimeout(() => setPuedeConfirmar(Date.now() >= new Date(reserva.inicio).getTime()),
      Math.min(espera + 50, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [reserva.inicio]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  return <Modal titulo="Registrar atención" onCerrar={onCerrar} pendiente={pendiente}>
    <p className="break-all text-xs text-neutral-500 dark:text-neutral-400">Reserva {reserva.id}</p>
    <div className="mt-5 border-t border-neutral-200 pt-5 dark:border-white/15">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">Cliente</p>
      <p className="mt-1 font-semibold">{reserva.cliente}</p>
    </div>
    <fetcher.Form method="post" action={pathname + search} className="mt-5 space-y-5">
      <input type="hidden" name="accion" value="atencion" />
      <input type="hidden" name="revision" value={reserva.revision} />
      <fieldset disabled={pendiente} className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Servicio realizado</legend>
        {servicios.map((opcion) => <label key={opcion.id} className="flex min-h-10 items-center gap-3 text-sm">
          <input type="radio" name="servicio" value={opcion.id} checked={servicio === opcion.id} required
            onChange={() => setServicio(opcion.id)} className="size-4 accent-blue-700" />
          {opcion.nombre}
        </label>)}
        {error?.campos?.servicio ? <p className="text-sm text-red-700 dark:text-red-400">{error.campos.servicio}</p> : null}
      </fieldset>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-neutral-600 dark:text-neutral-400">Precio de referencia</span>
        <span className="font-semibold tabular-nums">{precioReserva(referencia)}</span>
      </div>
      <CampoImporte importe={importe} onCambiar={setImporte} disabled={pendiente} error={error?.campos?.importe} />
      {cambio ? <div>
        <label htmlFor="observacion-atencion" className="mb-2 block text-sm font-medium">Motivo del cambio (obligatorio)</label>
        <textarea id="observacion-atencion" name="observacion" value={observacion}
          onChange={(event) => setObservacion(event.target.value)} required maxLength={500} rows={3}
          disabled={pendiente} aria-invalid={Boolean(error?.campos?.observacion)} aria-describedby="ayuda-observacion"
          className={campo} />
        <p id="ayuda-observacion" className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
          Indicá por qué el servicio o el importe difieren de la reserva original. Máximo 500 caracteres.
        </p>
        {error?.campos?.observacion ? <p className="mt-2 text-sm text-red-700 dark:text-red-400">{error.campos.observacion}</p> : null}
      </div> : null}
      <MedioPago disabled={pendiente} />
      {!puedeConfirmar ? <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Podés confirmar desde las {reserva.hora_inicio} del {reserva.fecha} (Buenos Aires).
      </p> : null}
      {error ? <div>
        <p ref={errorRef} role="alert" tabIndex={-1} className="text-sm text-red-700 outline-none dark:text-red-400">{error.message}</p>
        {fetcher.data?.revisar ? <button type="button" onClick={onRevisar} disabled={pendiente} className="mt-2 text-sm underline">
          Cerrar y revisar reserva
        </button> : null}
      </div> : null}
      <div className="border-t border-neutral-200 pt-5 dark:border-white/15">
        <div className="mb-4 flex items-center justify-between gap-3 font-semibold">
          <span>Total cobrado</span>
          <output htmlFor="importe" className="text-emerald-700 tabular-nums dark:text-emerald-400">
            {montoValido ? precioReserva(String(monto)) : "—"}
          </output>
        </div>
        <button type="submit" disabled={pendiente || !puedeConfirmar || !montoValido || (cambio && !observacion.trim())}
          className="w-full rounded-lg bg-blue-700 px-4 py-3 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
          {pendiente ? "Registrando…" : "Confirmar atención y cobro"}
        </button>
      </div>
    </fetcher.Form>
  </Modal>;
}

function BuscarClienteAtencion({ cliente, onCambiar, error }: {
  cliente: ClienteParaReserva | null; onCambiar: (cliente: ClienteParaReserva | null) => void; error?: string;
}) {
  const busqueda = useFetcher<typeof cargarAgenda>();
  const { pathname } = useLocation();
  const datos = busqueda.data?.modo === "alta" ? busqueda.data : null;
  const resultados = datos?.resultados;
  if (cliente) return <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-neutral-100 p-3 dark:bg-white/5">
    <p className="min-w-0"><strong className="block">{cliente.nombre}</strong>
      <span className="break-all text-sm">{cliente.email}</span></p>
    <button type="button" className={enlaceAuth} onClick={() => onCambiar(null)}>Cambiar cliente</button>
    {error ? <p className="w-full text-sm text-red-700 dark:text-red-400">{error}</p> : null}
  </div>;

  return <div className="space-y-3">
    <busqueda.Form method="get" action={pathname} className="space-y-3">
      <input type="hidden" name="nueva" value="1" />
      <Campo label="Buscar cliente por nombre o correo electrónico" type="search" name="q"
        defaultValue={datos?.q} required minLength={2} maxLength={254} error={error} />
      <button className={botonSecundario} disabled={busqueda.state !== "idle"}>Buscar cliente</button>
    </busqueda.Form>
    {datos?.aviso ? <p role="alert" className="text-sm text-red-700 dark:text-red-400">{datos.aviso}</p> : null}
    {resultados ? resultados.clientes.length ? <>
      <p role="status" className="text-sm">{resultados.hayMas
        ? "Hay más coincidencias; podés precisar la búsqueda." : "Seleccioná el cliente."}</p>
      <ul className="divide-y divide-neutral-200 dark:divide-white/15">{resultados.clientes.map((opcion) =>
        <li key={opcion.id}><button type="button" onClick={() => onCambiar(opcion)}
          className="w-full py-3 text-left">
          <span className={enlaceAuth}>{opcion.nombre}</span>{" "}
          <span className="break-all text-sm">{opcion.email}</span>
        </button></li>)}</ul>
    </> : <p role="status" className="text-sm">No se encontró un cliente con cuenta activa. Podés registrarlo como cliente ocasional.</p>
      : null}
  </div>;
}

export function FormularioAtencionSinReserva({ opciones, solicitud, destino, nombreBarbero }: {
  opciones: OpcionesAtencionSinReserva; solicitud: string; destino: string; nombreBarbero: string | null;
}) {
  const guardado = useFetcher<typeof guardarAgenda>();
  const revalidator = useRevalidator();
  const [solicitudActual] = useState(solicitud);
  const [tipoCliente, setTipoCliente] = useState("registrado");
  const [cliente, setCliente] = useState<ClienteParaReserva | null>(null);
  const [tipoMomento, setTipoMomento] = useState("ahora");
  const [servicio, setServicio] = useState("");
  const [importe, setImporte] = useState("");
  const [borrador, setBorrador] = useState({ nombre: "", telefono: "", fecha: opciones.hoy, hora: "", medio_pago: "efectivo" });
  const [revisando, setRevisando] = useState(false);
  const [campos, setCampos] = useState<Record<string, string>>();
  const tituloRevision = useRef<HTMLHeadingElement>(null);
  const respuesta = useRef<HTMLParagraphElement>(null);
  const error = guardado.data?.error;
  const pendiente = guardado.state !== "idle";
  const servicioElegido = opciones.servicios.find((opcion) => opcion.id === servicio);
  const aviso = tipoMomento === "ahora" ? guardado.data?.aviso ?? opciones.aviso : null;
  const nombreCliente = tipoCliente === "ocasional" ? borrador.nombre : cliente?.nombre;
  const momento = tipoMomento === "ahora" ? "Ahora" : `${fechaReserva(borrador.fecha)} · ${borrador.hora} (Buenos Aires)`;
  const medioPago = mediosPago.find(([valor]) => valor === borrador.medio_pago)?.[1];

  useEffect(() => { if (revisando) tituloRevision.current?.focus(); }, [revisando]);
  useEffect(() => { if (error) respuesta.current?.focus(); }, [error]);

  function revisar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((!cliente && tipoCliente === "registrado") || !servicioElegido) return;
    const datos = new FormData(event.currentTarget);
    const texto = (campo: string, anterior: string) => String(datos.get(campo) ?? anterior).trim();
    setBorrador({
      nombre: texto("nombre", borrador.nombre), telefono: texto("telefono", borrador.telefono),
      fecha: texto("fecha", borrador.fecha), hora: texto("hora", borrador.hora),
      medio_pago: texto("medio_pago", borrador.medio_pago),
    });
    setRevisando(true);
  }

  function editar() {
    setCampos(error?.campos);
    if (guardado.data) {
      guardado.reset();
      revalidator.revalidate();
    }
    setRevisando(false);
  }

  if (!opciones.servicios.length && !revisando) return <p role="status">El barbero no tiene servicios activos asignados.</p>;
  if (revisando) return <section aria-labelledby="revision-atencion" className="space-y-5">
    <h2 id="revision-atencion" ref={tituloRevision} tabIndex={-1} className="text-xl font-semibold">Revisá la atención</h2>
    <ResumenReserva filas={[
      { etiqueta: "Cliente", valor: nombreCliente },
      ...(nombreBarbero ? [{ etiqueta: "Barbero", valor: nombreBarbero }] : []),
      ...(tipoCliente === "ocasional" ? [{ etiqueta: "Teléfono", valor: borrador.telefono }] : []),
      { etiqueta: "Momento de la atención", valor: momento },
      { etiqueta: "Servicio realizado", valor: servicioElegido?.nombre ?? "Ya no está disponible" },
      { etiqueta: "Importe cobrado", valor: precioReserva(importe.replace(",", ".")) },
      { etiqueta: "Medio de pago", valor: medioPago },
    ]} />
    {error ? <p ref={respuesta} role="alert" tabIndex={-1} className="text-sm text-red-700 dark:text-red-400">{error.message}</p> : null}
    <guardado.Form method="post" action={destino} className="space-y-4">
      {Object.entries({
        ...borrador, solicitud: solicitudActual, servicio, importe,
        cliente: cliente?.id ?? "", tipo_cliente: tipoCliente, tipo_momento: tipoMomento,
      }).map(([nombre, valor]) => <input key={nombre} type="hidden" name={nombre} value={valor} />)}
      {aviso?.revision ? <fieldset key={aviso.revision} disabled={pendiente}
        className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/40 dark:text-amber-100">
        <legend className="sr-only">Aviso de reservas</legend>
        <p className="font-semibold">{nombreBarbero ?? "El barbero"} tiene reservas en curso o en los próximos 30 minutos.</p>
        <ul className="space-y-1">
          {aviso.reservas.map((reserva) => <li key={`${reserva.fecha}:${reserva.hora_inicio}:${reserva.hora_fin}`}>
            {fechaReserva(reserva.fecha)} · {reserva.hora_inicio} a {reserva.hora_fin}
          </li>)}
        </ul>
        <label className="flex min-h-10 items-center gap-3 border-t border-amber-300 pt-3 dark:border-amber-400/30">
          <input className="size-4 shrink-0 accent-blue-700" type="checkbox" name="revision_aviso" value={aviso.revision} required />
          Revisé las reservas y quiero continuar.
        </label>
      </fieldset> : null}
      <button type="submit" className={botonPrincipal} disabled={pendiente}>
        {pendiente ? "Registrando…" : "Confirmar atención y cobro"}
      </button>
      <button type="button" className={enlaceAuth} disabled={pendiente} onClick={editar}>Editar datos</button>
    </guardado.Form>
  </section>;

  return <div className="space-y-5">
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Cliente</legend>
      <div className="flex flex-wrap gap-x-5">
        {[["registrado", "Cliente con cuenta"], ["ocasional", "Cliente ocasional"]].map(([valor, etiqueta]) =>
          <label key={valor} className="flex min-h-11 items-center gap-2 text-sm">
            <input type="radio" name="tipo_cliente" value={valor} checked={tipoCliente === valor}
              onChange={() => setTipoCliente(valor)} className="size-4 accent-blue-700" />
            {etiqueta}
          </label>)}
      </div>
    </fieldset>
    {tipoCliente === "registrado" ? <BuscarClienteAtencion cliente={cliente} onCambiar={setCliente} error={campos?.["cliente.id"]} /> : null}
    <form onSubmit={revisar} className="space-y-5">
      {tipoCliente === "ocasional" ? <div className="space-y-4">
        <Campo label="Nombre completo" name="nombre" autoComplete="off" required
          minLength={2} maxLength={120} defaultValue={borrador.nombre} error={campos?.["cliente.nombre"]} />
        <Campo label="Teléfono" name="telefono" type="tel" autoComplete="off" required
          maxLength={30} defaultValue={borrador.telefono} error={campos?.["cliente.telefono"]} />
      </div> : null}
      <fieldset className="border-t border-neutral-200 pt-4 dark:border-white/15">
        <legend className="text-sm font-semibold">Momento de la atención</legend>
        <div className="flex flex-wrap gap-x-5">
          {[["ahora", "Ahora"], ["anterior", "Atención anterior"]].map(([valor, etiqueta]) =>
            <label key={valor} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="radio" name="tipo_momento" value={valor} checked={tipoMomento === valor}
                onChange={() => setTipoMomento(valor)} className="size-4 accent-blue-700" />
              {etiqueta}
            </label>)}
        </div>
        {tipoMomento === "anterior" ? <div className="mt-2 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Fecha" name="fecha" type="date" min={opciones.fecha_minima} max={opciones.hoy}
              defaultValue={borrador.fecha} required error={campos?.["momento.fecha"]} />
            <Campo label="Hora" name="hora" type="time" defaultValue={borrador.hora} required error={campos?.["momento.hora"]} />
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">Hora de Buenos Aires. Podés cargar hoy o los seis días anteriores.</p>
        </div> : null}
      </fieldset>
      <div>
        <label htmlFor="servicio-realizado" className="mb-2 block text-sm font-medium">Servicio realizado</label>
        <select id="servicio-realizado" className={campo} value={servicioElegido ? servicio : ""} required
          aria-invalid={Boolean(campos?.servicio)} onChange={(event) => {
            const nuevo = opciones.servicios.find((opcion) => opcion.id === event.target.value);
            setServicio(event.target.value);
            setImporte(nuevo?.precio_referencia ?? "");
          }}>
          <option value="" disabled>Elegí un servicio</option>
          {opciones.servicios.map((opcion) => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}
        </select>
        {campos?.servicio ? <p className="mt-2 text-sm text-red-700 dark:text-red-400">{campos.servicio}</p> : null}
        {servicioElegido ? <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
          Precio de referencia: {precioReserva(servicioElegido.precio_referencia)}
        </p> : null}
      </div>
      <CampoImporte importe={importe} onCambiar={setImporte} error={campos?.importe} />
      <MedioPago inicial={borrador.medio_pago} error={campos?.medio_pago} />
      <button className={botonPrincipal} disabled={tipoCliente === "registrado" && !cliente}>Revisar atención</button>
    </form>
  </div>;
}
