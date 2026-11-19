import { useCallback, useState } from "react";
import { data, Form, Link, replace, useNavigation, useRevalidator } from "react-router";
import type { Route } from "./+types/admin-usuarios";
import { api, errorApi, type ErrorApi, type ListadoUsuarios } from "../lib/api.server";
import { requerirRol } from "../lib/sesion.server";
import { PaginaAdmin } from "../components/pagina-admin";
import { FormularioUsuario, nombresRol, type OperacionUsuario } from "../components/formulario-usuario";

export function meta() { return [{ title: "Usuarios — BarberOs" }]; }

type Filtros = { busqueda: string; rol: string; estado: string };

function urlUsuarios(filtros: Filtros, pagina = 1) {
  const params = new URLSearchParams();
  for (const [campo, valor] of Object.entries(filtros)) {
    if (valor) params.set(campo, valor);
  }
  if (pagina > 1) params.set("pagina", String(pagina));
  return `/admin/usuarios${params.size ? `?${params}` : ""}`;
}

export async function loader({ request }: Route.LoaderArgs) {
  const usuario = await requerirRol(request, "administrador");
  const params = new URL(request.url).searchParams;
  const filtros: Filtros = {
    busqueda: (params.get("busqueda") ?? "").trim(),
    rol: params.get("rol") ?? "",
    estado: params.get("estado") ?? "",
  };
  const pagina = params.get("pagina") ?? "1";
  const consulta = new URLSearchParams({ ...filtros, pagina });
  const response = await api(request, `/usuarios?${consulta}`);
  const vacio: ListadoUsuarios = { usuarios: [], paginacion: { pagina: 1, porPagina: 10, total: 0, totalPaginas: 1 } };
  if (!response.ok) return data({ usuario, ...vacio, filtros, error: (await errorApi(response)).message },
    { status: response.status, headers: { "Cache-Control": "no-store" } });
  const body = await response.json() as ListadoUsuarios;
  if (Number(pagina) !== body.paginacion.pagina) {
    throw replace(urlUsuarios(filtros, body.paginacion.pagina));
  }
  return data({ usuario, ...body, filtros, error: null }, { headers: { "Cache-Control": "no-store" } });
}

export async function action({ request }: Route.ActionArgs) {
  await requerirRol(request, "administrador");
  const form = await request.formData();
  const operacion = String(form.get("operacion") ?? "");
  const id = String(form.get("id") ?? "");
  let ruta: string;
  let body: Record<string, unknown>;
  const fallo = (error: ErrorApi["error"], status: number) => data({ error, mensaje: null }, { status });
  if (operacion !== "crear" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return fallo({ message: "El identificador de usuario no es válido." }, 400);
  }
  if (operacion === "crear" || operacion === "editar") {
    ruta = operacion === "crear" ? "/usuarios" : `/usuarios/${id}/editar`;
    body = { email: String(form.get("email") ?? "") };
    for (const campo of ["nombre", "telefono"]) {
      if (form.has(campo)) body[campo] = String(form.get(campo));
    }
    if (operacion === "crear") {
      body.rol = String(form.get("rol") ?? "");
      body.password = String(form.get("password") ?? "");
    }
  } else if (operacion === "clave") {
    ruta = `/usuarios/${id}/clave`;
    body = { password: String(form.get("password") ?? "") };
  } else if (operacion === "estado") {
    if (!["true", "false"].includes(String(form.get("activo")))) return fallo({ message: "El estado no es válido." }, 400);
    ruta = `/usuarios/${id}/estado`;
    body = { activo: form.get("activo") === "true" };
  } else {
    return fallo({ message: "La operación no es válida." }, 400);
  }
  const response = await api(request, ruta, body);
  if (!response.ok) return fallo(await errorApi(response), response.status);
  const resultado = await response.json() as { mensaje: string };
  return data({ error: null, mensaje: resultado.mensaje });
}

export default function Usuarios({ loaderData }: Route.ComponentProps) {
  const [operacion, setOperacion] = useState<OperacionUsuario | null>(null);
  const [mensaje, setMensaje] = useState("");
  const revalidator = useRevalidator();
  const navegacion = useNavigation();
  const { filtros, paginacion } = loaderData;
  const cargando = navegacion.state !== "idle";
  const hayFiltros = Object.values(filtros).some(Boolean);
  const cerrar = useCallback(() => setOperacion(null), []);
  const completado = useCallback((texto: string) => { setOperacion(null); setMensaje(texto); }, []);
  function abrir(nueva: OperacionUsuario) { setMensaje(""); setOperacion(nueva); }

  return <PaginaAdmin titulo="Usuarios">
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
      <p className="max-w-xl text-neutral-600 dark:text-neutral-400">Administrá las cuentas de clientes, barberos y administradores.</p>
      <button onClick={() => abrir({ tipo: "crear" })} className="rounded-full bg-blue-700 px-6 py-3 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500">Crear usuario</button>
    </div>
    <Form key={JSON.stringify(filtros)} method="get" action="/admin/usuarios"
      role="search" aria-label="Filtrar usuarios" className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_10rem_11rem_auto] lg:items-end">
      <div>
        <label htmlFor="busqueda" className="mb-2 block text-sm font-medium">Nombre o correo</label>
        <input id="busqueda" name="busqueda" type="search" maxLength={254} defaultValue={filtros.busqueda}
          placeholder="Buscar usuario" className={claseFiltro} />
      </div>
      <div>
        <label htmlFor="filtro-rol" className="mb-2 block text-sm font-medium">Rol</label>
        <select id="filtro-rol" name="rol" defaultValue={filtros.rol} className={claseFiltro}>
          <option value="">Todos los roles</option>
          {Object.entries(nombresRol).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="filtro-estado" className="mb-2 block text-sm font-medium">Estado</label>
        <select id="filtro-estado" name="estado" defaultValue={filtros.estado} className={claseFiltro}>
          <option value="">Todos los estados</option>
          <option value="habilitado">Habilitado</option>
          <option value="deshabilitado">Deshabilitado</option>
        </select>
      </div>
      <div className="flex items-center gap-4 sm:self-end">
        <button type="submit" disabled={cargando} className="rounded-full bg-blue-700 px-6 py-3 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500">Filtrar</button>
        <Link to="/admin/usuarios" onClick={(event) => event.currentTarget.closest("form")?.reset()}
          className="py-3 text-sm text-blue-700 underline underline-offset-4 dark:text-blue-400">Limpiar</Link>
      </div>
    </Form>
    <div role="status" className="mb-4 text-sm text-blue-700 dark:text-blue-400">{mensaje}</div>
    {loaderData.error ? <div role="alert" className="rounded-xl border border-red-200 p-5 dark:border-red-400/30">
      <p>{loaderData.error}</p>
      <button onClick={() => revalidator.revalidate()} disabled={revalidator.state !== "idle"} className="mt-3 underline">Reintentar</button>
    </div> : <>
      <div role="region" aria-label="Tabla de usuarios con desplazamiento horizontal" tabIndex={0}
        aria-busy={cargando} className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400">
      <table aria-label="Usuarios de la barbería" className="w-full min-w-[700px] table-fixed text-left text-sm">
        <colgroup><col className="w-[36%]" /><col className="w-[18%]" /><col className="w-[20%]" /><col className="w-[26%]" /></colgroup>
        <thead className="border-b border-neutral-200 text-neutral-600 dark:border-white/15 dark:text-neutral-400">
          <tr>{["Usuario", "Rol", "Estado", "Acciones"].map((titulo) => <th key={titulo} scope="col" className="px-3 py-4 font-medium first:pl-0">{titulo}</th>)}</tr>
        </thead>
        <tbody>
          {loaderData.usuarios.map((usuario) => <tr key={usuario.id} className="border-b border-neutral-200 dark:border-white/15">
            <td className="py-5 pr-3">
              <span className="block break-words text-base font-medium">{usuario.nombre ?? usuario.email}
                {usuario.id === loaderData.usuario.id ? <span className="ml-2 text-xs text-neutral-500 dark:text-neutral-400">(Vos)</span> : null}
              </span>
              {usuario.nombre ? <span className="mt-1 block break-words text-neutral-600 dark:text-neutral-400">{usuario.email}</span> : null}
              {usuario.telefono ? <span className="mt-1 block text-neutral-500 dark:text-neutral-400">{usuario.telefono}</span> : null}
            </td>
            <td className="px-3 py-5">{nombresRol[usuario.rol]}</td>
            <td className="px-3 py-5">
              <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${usuario.activo ? "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200" : "bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300"}`}>
                {usuario.activo ? "Habilitado" : "Deshabilitado"}
              </span>
            </td>
            <td className="py-5 pl-3">
              <div className="flex gap-1">
                <BotonAccion tipo="editar" etiqueta={`Editar ${usuario.email}`} onClick={() => abrir({ tipo: "editar", usuario })} />
                <BotonAccion tipo="clave" etiqueta={`Cambiar contraseña de ${usuario.email}`} onClick={() => abrir({ tipo: "clave", usuario })} />
                {usuario.id !== loaderData.usuario.id ? <BotonAccion tipo={usuario.activo ? "deshabilitar" : "habilitar"}
                  etiqueta={`${usuario.activo ? "Deshabilitar" : "Habilitar"} ${usuario.email}`} onClick={() => abrir({ tipo: "estado", usuario })} /> : null}
              </div>
            </td>
          </tr>)}
        </tbody>
      </table>
      </div>
      {loaderData.usuarios.length === 0 ? <p className="py-10 text-neutral-600 dark:text-neutral-400">
        {hayFiltros ? "No hay usuarios que coincidan con los filtros." : "No hay usuarios para mostrar."}
      </p> : null}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
        <p aria-live="polite" className="text-neutral-600 dark:text-neutral-400">
          {paginacion.total === 0 ? "0 usuarios" : `Mostrando ${(paginacion.pagina - 1) * paginacion.porPagina + 1}–${Math.min(paginacion.pagina * paginacion.porPagina, paginacion.total)} de ${paginacion.total} usuarios`}
        </p>
        <nav aria-label="Paginación de usuarios" className="flex flex-wrap items-center gap-3">
          {paginacion.pagina > 1 ? <Link to={urlUsuarios(filtros, paginacion.pagina - 1)} className={clasePagina}>Anterior</Link>
            : <span aria-disabled="true" className={`${clasePagina} opacity-40`}>Anterior</span>}
          <span>Página {paginacion.pagina} de {paginacion.totalPaginas}</span>
          {paginacion.pagina < paginacion.totalPaginas ? <Link to={urlUsuarios(filtros, paginacion.pagina + 1)} className={clasePagina}>Siguiente</Link>
            : <span aria-disabled="true" className={`${clasePagina} opacity-40`}>Siguiente</span>}
        </nav>
      </div>
    </>}
    {operacion ? <FormularioUsuario operacion={operacion} onCerrar={cerrar} onCompletado={completado} /> : null}
  </PaginaAdmin>;
}

const claseFiltro = "w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/20 dark:border-white/20 dark:bg-gray-950 dark:focus:border-blue-400";
const clasePagina = "rounded-full border border-neutral-300 px-4 py-3 dark:border-white/20";

function BotonAccion({ tipo, etiqueta, onClick }: {
  tipo: "editar" | "clave" | "habilitar" | "deshabilitar"; etiqueta: string; onClick: () => void;
}) {
  return <button type="button" onClick={onClick} aria-label={etiqueta} title={etiqueta}
    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-700 dark:text-blue-400 dark:hover:bg-blue-950 dark:focus-visible:outline-blue-400">
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      {tipo === "editar" ? <><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z" /><path d="M13 20h7" /></>
        : tipo === "clave" ? <><circle cx="8" cy="8" r="5" /><path d="m12 12 9 9m-4-4 3-3m-6 0 3-3" /></>
        : <><circle cx="12" cy="12" r="9" />{tipo === "habilitar" ? <path d="m8 12 3 3 5-6" /> : <path d="m6 6 12 12" />}</>}
    </svg>
  </button>;
}
