import { useCallback, useState } from "react";
import { data, Link, useLocation, useRevalidator } from "react-router";
import type { Route } from "./+types/admin-barbero-detalle";
import { api, errorApi, type DetalleBarbero, type ErrorApi } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaAdmin } from "../components/pagina-admin";
import { FormularioBarberoServicios } from "../components/formulario-barbero-servicios";
import { diasLaborales, FormularioBarberoJornada } from "../components/formulario-barbero-jornada";

export function meta() { return [{ title: "Ficha del barbero — BarberOs" }]; }
const idValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loader({ request, params }: Route.LoaderArgs) {
  await requerirRol(request, "administrador");
  const response = await api(request, `/barberos/${encodeURIComponent(params.id)}`);
  if (!response.ok) return data({ detalle: null, error: (await errorApi(response)).message },
    { status: response.status, headers: { "Cache-Control": "no-store" } });
  return data({ detalle: await response.json() as DetalleBarbero, error: null }, { headers: { "Cache-Control": "no-store" } });
}

export async function action({ request, params }: Route.ActionArgs) {
  await requerirRol(request, "administrador");
  const fallo = (error: ErrorApi["error"], status: number) => data({ error, mensaje: null }, { status });
  if (!idValido.test(params.id)) return fallo({ message: "El identificador de barbero no es válido." }, 400);
  const form = await request.formData();
  const operacion = String(form.get("operacion") ?? "");
  let body: unknown;
  if (operacion === "servicios") {
    body = { servicios: form.getAll("servicios").map(String) };
  } else if (operacion === "jornada") {
    const dia = String(form.get("dia_semana") ?? "");
    if (!/^[1-6]$/.test(dia)) return fallo({ message: "El día de la semana no es válido." }, 400);
    let bloques: unknown;
    try { bloques = JSON.parse(String(form.get("bloques") ?? "")); }
    catch { return fallo({ message: "Los tramos del día no son válidos." }, 400); }
    body = { dia_semana: Number(dia), bloques };
  } else {
    return fallo({ message: "La operación no es válida." }, 400);
  }
  const response = await api(request, `/barberos/${params.id}/${operacion}`, body);
  if (!response.ok) return fallo(await errorApi(response), response.status);
  const resultado = await response.json() as { mensaje: string };
  return data({ error: null, mensaje: resultado.mensaje });
}

type Edicion = { tipo: "servicios" } | { tipo: "jornada"; dia: number };
const claseEditar = "shrink-0 rounded-full border border-neutral-300 px-4 py-3 text-sm font-medium hover:bg-neutral-50 dark:border-white/20 dark:hover:bg-white/10";

export default function FichaBarbero({ loaderData }: Route.ComponentProps) {
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [mensaje, setMensaje] = useState("");
  const { search } = useLocation();
  const revalidator = useRevalidator();
  const cerrar = useCallback(() => setEdicion(null), []);
  const completado = useCallback((texto: string) => { setEdicion(null); setMensaje(texto); }, []);
  function editar(nueva: Edicion) { setMensaje(""); setEdicion(nueva); }
  const { detalle } = loaderData;
  if (!detalle) return <PaginaAdmin titulo="Ficha del barbero">
    <Link to={`/admin/barberos${search}`} className="text-blue-700 underline dark:text-blue-400">Volver a Barberos</Link>
    <div role="alert" className="mt-6 rounded-xl border border-red-200 p-5 dark:border-red-400/30">
      <p>{loaderData.error}</p><button onClick={() => revalidator.revalidate()} disabled={revalidator.state !== "idle"} className="mt-3 underline">Reintentar</button>
    </div>
  </PaginaAdmin>;
  const asignados = detalle.servicios.filter((s) => s.asignado);
  return <PaginaAdmin titulo="Ficha del barbero">
    <Link to={`/admin/barberos${search}`} className="text-sm text-blue-700 underline dark:text-blue-400">Volver a Barberos</Link>
    <div className="mt-6 mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 className="break-words text-2xl font-semibold tracking-tight">{detalle.barbero.nombre}</h2>
        <p className="mt-2 break-words text-neutral-600 dark:text-neutral-400">{detalle.barbero.email}</p>
        <p className="mt-2 text-sm">Estado: {detalle.barbero.activo ? "Activo" : "Inactivo"}</p>
      </div>
      <Link to="/admin/usuarios?rol=barbero" className="py-3 text-sm text-blue-700 underline dark:text-blue-400">Gestionar cuenta en Usuarios</Link>
    </div>
    {!detalle.barbero.activo ? <p className="mb-6 rounded-xl bg-neutral-100 p-4 text-sm dark:bg-white/10">
      El barbero está inactivo. Su configuración se conserva, pero no estará disponible para atender mientras su cuenta o ficha estén inactivas.
    </p> : null}
    <div role="status" className="mb-4 text-sm text-blue-700 dark:text-blue-400">{mensaje}</div>
    <section aria-labelledby="titulo-servicios" className="border-t border-neutral-200 pt-6 dark:border-white/15">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <h2 id="titulo-servicios" className="text-xl font-semibold">Servicios habilitados</h2>
        <button onClick={() => editar({ tipo: "servicios" })} className={claseEditar}>Editar servicios</button>
      </div>
      {asignados.length > 0 ? <ul className="divide-y divide-neutral-200 dark:divide-white/10">
        {asignados.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span className="min-w-0 break-words">{s.nombre}</span>
          <span className={`text-sm ${s.activo ? "text-blue-700 dark:text-blue-400" : "text-neutral-500 dark:text-neutral-400"}`}>
            {s.activo ? "Habilitado" : "Inactivo en el catálogo"}
          </span>
        </li>)}
      </ul> : <p className="py-3 text-neutral-600 dark:text-neutral-400">Sin servicios asignados.</p>}
      {detalle.servicios.length === 0 ? <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
        No hay servicios activos para asignar. <Link to="/admin/servicios" className="text-blue-700 underline dark:text-blue-400">Administrar Servicios</Link>.
      </p> : null}
    </section>
    <section aria-labelledby="titulo-jornada" className="mt-10 border-t border-neutral-200 pt-6 dark:border-white/15">
      <h2 id="titulo-jornada" className="text-xl font-semibold">Jornada semanal</h2>
      <p className="mt-3 mb-5 max-w-2xl text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
        Horarios habituales de lunes a sábado, de 08:00 a 20:00, en hora local de la barbería.
        Un día sin bloques queda sin atención. Las ausencias puntuales no se configuran acá.
      </p>
      <div className="divide-y divide-neutral-200 dark:divide-white/10">
        {diasLaborales.map((nombre, indice) => {
          const bloques = detalle.horarios.filter((h) => h.dia_semana === indice + 1);
          return <div key={nombre} className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div className="min-w-0">
              <h3 className="font-medium">{nombre}</h3>
              {bloques.length > 0 ? <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm tabular-nums">
                {bloques.map((b) => <li key={b.id}>{b.hora_inicio}–{b.hora_fin}</li>)}
              </ul> : <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">Sin jornada</p>}
            </div>
            <button onClick={() => editar({ tipo: "jornada", dia: indice + 1 })} className={claseEditar} aria-label={`Editar jornada del ${nombre.toLowerCase()}`}>Editar jornada</button>
          </div>;
        })}
      </div>
    </section>
    {edicion?.tipo === "servicios" ? <FormularioBarberoServicios detalle={detalle} onCerrar={cerrar} onCompletado={completado} /> : null}
    {edicion?.tipo === "jornada" ? <FormularioBarberoJornada dia={edicion.dia} horarios={detalle.horarios} onCerrar={cerrar} onCompletado={completado} /> : null}
  </PaginaAdmin>;
}
