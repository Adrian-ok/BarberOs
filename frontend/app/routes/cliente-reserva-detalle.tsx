import { data, Link } from "react-router";
import type { Route } from "./+types/cliente-reserva-detalle";
import { api, errorApi, type ComprobanteReserva } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaCliente } from "../components/pagina-cliente";
import { EstadoReserva } from "../components/estado-reserva";
import { fechaReserva, precioReserva, ResumenReserva } from "../components/flujo-reserva";

export function meta() { return [{ title: "Detalle de reserva — BarberOs" }]; }

const idValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const urlHistorial = (pagina: number) => `/cliente/historial${pagina > 1 ? `?pagina=${pagina}` : ""}`;
const botonAccion = "rounded-full border px-6 py-3 text-sm font-medium";

function paginaValida(valor: string | null) {
  return valor && /^[1-9]\d*$/.test(valor) ? Number(valor) : 1;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requerirRol(request, "cliente");
  const pagina = paginaValida(new URL(request.url).searchParams.get("pagina"));
  if (!idValido.test(params.id)) {
    return data({ reserva: null, error: "No encontramos la reserva.", pagina, puedeModificar: false },
      { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const response = await api(request, `/reservas/${encodeURIComponent(params.id)}`);
  if (!response.ok) {
    return data({ reserva: null, error: (await errorApi(response)).message, pagina, puedeModificar: false },
      { status: response.status, headers: { "Cache-Control": "no-store" } });
  }
  const reserva = (await response.json() as { reserva: ComprobanteReserva }).reserva;
  const fin = new Date(`${reserva.fecha}T${reserva.hora_fin}:00-03:00`).getTime();
  return data({
    reserva, error: null, pagina,
    puedeModificar: reserva.estado === "confirmada" && fin > Date.now(),
  }, { headers: { "Cache-Control": "no-store" } });
}

export default function DetalleReserva({ loaderData }: Route.ComponentProps) {
  const { reserva, error, pagina, puedeModificar } = loaderData;
  return <PaginaCliente titulo="Detalle de reserva">
    <Link to={urlHistorial(pagina)} className="text-sm font-medium text-blue-700 underline underline-offset-4 dark:text-blue-400">
      Volver al historial
    </Link>
    {error || !reserva ? <div role="alert" className="mt-8 rounded-xl border border-red-200 p-5 dark:border-red-400/30">
      <p>{error ?? "No encontramos la reserva."}</p>
    </div> : <>
      <div className="mt-8"><EstadoReserva estado={reserva.estado} /></div>
      <div className="mt-6">
        <ResumenReserva filas={[
          { etiqueta: "Servicio", valor: reserva.servicio },
          { etiqueta: "Duración estimada", valor: `${reserva.duracion_minutos} minutos` },
          { etiqueta: "Barbero", valor: reserva.barbero },
          { etiqueta: "Fecha", valor: fechaReserva(reserva.fecha) },
          { etiqueta: "Horario", valor: `${reserva.hora_inicio} a ${reserva.hora_fin} · Buenos Aires` },
          { etiqueta: "Precio de referencia al reservar", valor: precioReserva(reserva.precio_referencia) },
          { etiqueta: "Cliente", valor: reserva.cliente },
          { etiqueta: "Número de reserva", valor: reserva.id },
        ]} />
      </div>
      {puedeModificar ? <section aria-labelledby="acciones-reserva" className="mt-10 border-t border-neutral-200 pt-8 dark:border-white/10">
        <h2 id="acciones-reserva" className="text-lg font-medium">Acciones</h2>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <button type="button" className={`${botonAccion} border-red-300 text-red-700 hover:bg-red-50 dark:border-red-400/40 dark:text-red-400 dark:hover:bg-red-950/30`}>
            Cancelar reserva
          </button>
          <button type="button" className={`${botonAccion} border-neutral-300 hover:bg-neutral-100 dark:border-white/20 dark:hover:bg-white/10`}>
            Reprogramar
          </button>
        </div>
        <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
          La cancelación y la reprogramación estarán disponibles próximamente.
        </p>
      </section> : null}
    </>}
  </PaginaCliente>;
}
