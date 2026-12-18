export interface Usuario {
  id: string;
  email: string;
  rol: "cliente" | "barbero" | "administrador";
  nombre: string | null;
  telefono: string | null;
}

export interface ErrorApi {
  error: { message: string; campos?: Record<string, string> };
}

export interface UsuarioAdministrado extends Usuario {
  activo: boolean;
}

export interface ListadoUsuarios {
  usuarios: UsuarioAdministrado[];
  paginacion: { pagina: number; porPagina: number; total: number; totalPaginas: number };
}

export interface Servicio {
  id: string;
  nombre: string;
  precio_referencia: string;
  duracion_minutos: number;
  activo: boolean;
}

export interface ListadoServicios {
  servicios: Servicio[];
  paginacion: ListadoUsuarios["paginacion"];
}

export interface Barbero {
  id: string;
  usuario_id: string;
  nombre: string;
  email: string;
  activo: boolean;
}

export interface ListadoBarberos {
  barberos: (Barbero & { servicios_habilitados: number; dias_laborales: number })[];
  paginacion: ListadoUsuarios["paginacion"];
}

export interface HorarioLaboral {
  id: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
}

export interface DetalleBarbero {
  barbero: Barbero;
  servicios: { id: string; nombre: string; activo: boolean; asignado: boolean }[];
  horarios: HorarioLaboral[];
}

export interface OpcionesReserva {
  servicios: Pick<Servicio, "id" | "nombre" | "precio_referencia" | "duracion_minutos">[];
  barberos: { id: string; nombre: string }[];
  zonaHoraria: string;
  hoy: string;
  dias: { fecha: string; horas: { inicio: string; fin: string }[] }[];
}

export interface OpcionesReprogramacion extends OpcionesReserva {
  reserva: DetalleReserva;
  seleccion: { servicio: string; barbero: string };
}

export interface ClienteParaReserva { id: string; nombre: string; email: string }
export interface OpcionesAltaBarbero extends Pick<OpcionesReserva, "servicios" | "dias"> {
  cliente: ClienteParaReserva;
}

export interface ComprobanteReserva {
  id: string;
  estado: "confirmada" | "cancelada" | "atendida" | "ausente";
  servicio: string;
  barbero: string;
  cliente: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  duracion_minutos: number;
  precio_referencia: string;
  puede_reprogramar: boolean;
  puede_cancelar: boolean;
  motivo_cancelacion: string | null;
}

export interface DetalleReserva extends ComprobanteReserva {
  revision: string;
}

export type ReservaBarbero = Pick<ComprobanteReserva,
  "id" | "servicio" | "barbero" | "cliente" | "fecha" | "hora_inicio" | "hora_fin" |
  "duracion_minutos" | "precio_referencia"> & {
    estado: Exclude<ComprobanteReserva["estado"], "cancelada">;
    servicio_reservado_id: string;
    inicio: string;
    revision: string;
    puede_reprogramar: boolean;
    puede_cancelar: boolean;
    puede_marcar_ausencia: boolean;
    cliente_telefono: string;
    cliente_email: string;
  };

export type ServicioAtencion = Pick<Servicio, "id" | "nombre" | "precio_referencia">;

export interface AvisoReservasAtencion {
  revision: string | null;
  reservas: { fecha: string; hora_inicio: string; hora_fin: string }[];
}

export interface OpcionesAtencionSinReserva {
  servicios: ServicioAtencion[];
  hoy: string;
  fecha_minima: string;
  aviso: AvisoReservasAtencion;
}

export interface ReprogramacionBarbero {
  reserva: Pick<ReservaBarbero, "id" | "cliente" | "servicio" | "fecha" | "hora_inicio" | "hora_fin" | "revision">;
  hoy: string;
  zonaHoraria: string;
  dias: OpcionesReserva["dias"];
}

export interface AgendaBarbero {
  fecha: string;
  desde: string;
  dias: number;
  vista: "dia" | "semana";
  hoy: string;
  zonaHoraria: string;
  turnos: {
    id: string; fecha: string; inicio: string; fin: string; cliente: string; servicio: string;
    estado: Exclude<ComprobanteReserva["estado"], "cancelada">;
  }[];
  jornada: { dia_semana: number; inicio: string; fin: string }[];
  bloqueos: { id: string; inicio: string; fin: string; puede_levantar: boolean }[];
}

export interface PreviaBloqueo {
  inicio: string;
  fin: string;
  revision: string;
  reservas: { id: string; inicio: string; fin: string; cliente: string; servicio: string }[];
}

export interface FechasPanel {
  desde: string;
  hasta: string;
  anterior: string | null;
  siguiente: string | null;
}

export interface PanelBarbero extends FechasPanel {
  turno: (Pick<AgendaBarbero["turnos"][number], "id" | "fecha" | "inicio" | "fin" | "cliente" | "servicio"> & {
    enCurso: boolean;
  }) | null;
  atenciones: { total: number; conReserva: number; sinReserva: number };
  cobros: { total: string; efectivo: string; transferencia: string; tarjeta: string };
  ausencias: number;
  cancelaciones: number;
}

export interface PanelAdmin extends FechasPanel, Pick<PanelBarbero, "atenciones" | "cobros"> {
  barberosHabilitados: number;
  reservas: Record<ComprobanteReserva["estado"], number>;
  porBarbero: { id: string; nombre: string; atenciones: number; importe: string }[];
}

export interface ListadoReservas {
  reservas: ComprobanteReserva[];
  paginacion: ListadoUsuarios["paginacion"];
}

export interface AtencionHistorial {
  id: string;
  fecha: string;
  cliente: string;
  servicio: string;
  origen: "con_reserva" | "ocasional";
  importe: string | null;
  medio_pago: "efectivo" | "transferencia" | "tarjeta" | null;
}

export interface DetalleAtencionHistorial extends AtencionHistorial {
  reserva_inicio: string | null;
  reserva_fin: string | null;
}

export interface ListadoAtenciones {
  atenciones: AtencionHistorial[];
  paginacion: ListadoUsuarios["paginacion"];
}

export function filtrosHistorialAtenciones(params: URLSearchParams) {
  return {
    desde: params.get("desde") ?? "",
    hasta: params.get("hasta") ?? "",
    cliente: (params.get("cliente") ?? "").trim(),
    origen: params.get("origen") ?? "",
  };
}

export function apiHistorial(barberoId?: string) {
  if (barberoId === undefined) return "/barbero/historial";
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(barberoId)) {
    throw new Response("El barbero no está disponible.", { status: 404 });
  }
  return `/barberos/${barberoId}/historial`;
}

export async function api(request: Request, ruta: string, body?: unknown, signal = AbortSignal.timeout(10_000)): Promise<Response> {
  const headers = new Headers();
  const cookie = request.headers.get("Cookie");
  if (cookie) headers.set("Cookie", cookie);
  if (body !== undefined) {
    // Los formularios solo aceptan envíos desde el mismo origen.
    const origin = request.headers.get("Origin");
    if (origin && origin !== new URL(request.url).origin) {
      throw new Response("Origen de la solicitud no permitido.", { status: 403 });
    }
    headers.set("Content-Type", "application/json");
  }
  try {
    return await fetch(`${import.meta.env.VITE_API_URL || "http://localhost:3000"}/api${ruta}`, {
      method: body === undefined ? "GET" : "POST",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    console.error("[api] No se pudo conectar con el backend.");
    return Response.json(
      { error: { message: "No pudimos conectar con el servidor. Intentá nuevamente." } },
      { status: 503 },
    );
  }
}

export function headersSesion(response: Response): Headers {
  const headers = new Headers({ "Cache-Control": "no-store" });
  for (const cookie of response.headers.getSetCookie()) headers.append("Set-Cookie", cookie);
  return headers;
}

export async function errorApi(response: Response): Promise<ErrorApi["error"]> {
  if (response.status >= 500) {
    return { message: "No pudimos completar la solicitud. Intentá nuevamente." };
  }
  try {
    const body = await response.json() as ErrorApi;
    return body.error ?? { message: "No se pudo completar la solicitud." };
  } catch {
    return { message: "No se pudo completar la solicitud." };
  }
}
