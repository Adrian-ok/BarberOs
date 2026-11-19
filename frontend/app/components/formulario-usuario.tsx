import { useEffect, useState } from "react";
import { useFetcher, useLocation } from "react-router";
import type { action } from "../routes/admin-usuarios";
import type { Usuario, UsuarioAdministrado } from "../lib/api.server";
import { botonPrincipal, Campo, ErrorFormulario } from "./pagina-auth";
import { Modal } from "./modal";

export const nombresRol = { cliente: "Cliente", barbero: "Barbero", administrador: "Administrador" };
export type OperacionUsuario =
  | { tipo: "crear" }
  | { tipo: "editar" | "clave" | "estado"; usuario: UsuarioAdministrado };

export function FormularioUsuario({ operacion, onCerrar, onCompletado }: {
  operacion: OperacionUsuario; onCerrar: () => void; onCompletado: (mensaje: string) => void;
}) {
  const fetcher = useFetcher<typeof action>();
  const { search } = useLocation();
  const usuario = operacion.tipo === "crear" ? undefined : operacion.usuario;
  const [rol, setRol] = useState<Usuario["rol"]>(usuario?.rol ?? "cliente");
  const pendiente = fetcher.state !== "idle";
  const error = fetcher.data?.error;
  const esDatos = operacion.tipo === "crear" || operacion.tipo === "editar";
  const titulo = operacion.tipo === "crear" ? "Crear usuario"
    : operacion.tipo === "editar" ? "Editar usuario"
    : operacion.tipo === "clave" ? "Cambiar contraseña"
    : usuario?.activo ? "Deshabilitar usuario" : "Habilitar usuario";
  const accion = operacion.tipo === "editar" ? "Guardar cambios"
    : operacion.tipo === "clave" ? "Guardar contraseña" : titulo;

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.mensaje) onCompletado(fetcher.data.mensaje);
  }, [fetcher.state, fetcher.data, onCompletado]);

  return <Modal titulo={titulo} onCerrar={onCerrar} pendiente={pendiente}>
    <fetcher.Form method="post" action={`/admin/usuarios${search}`} className="space-y-5">
      <input type="hidden" name="operacion" value={operacion.tipo} />
      {usuario ? <input type="hidden" name="id" value={usuario.id} /> : null}
      {esDatos ? <>
        {operacion.tipo === "crear" ? <div>
          <label htmlFor="rol" className="mb-2 block text-sm font-medium">Rol</label>
          <select id="rol" name="rol" value={rol} onChange={(event) => setRol(event.target.value as Usuario["rol"])}
            className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 dark:border-white/20 dark:bg-gray-950">
            {Object.entries(nombresRol).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div> : <p className="text-sm text-neutral-600 dark:text-neutral-400">Rol: {nombresRol[rol]}. El rol no se puede cambiar.</p>}
        <Campo name="email" label="Email" type="email" autoComplete="off" required maxLength={254}
          defaultValue={usuario?.email} error={error?.campos?.email} />
        {rol !== "administrador" ? <Campo name="nombre" label="Nombre completo" autoComplete="off" required minLength={2} maxLength={120}
          defaultValue={usuario?.nombre ?? ""} error={error?.campos?.nombre} /> : null}
        {rol === "cliente" ? <Campo name="telefono" label="Teléfono" type="tel" autoComplete="off" required maxLength={30}
          defaultValue={usuario?.telefono ?? ""} error={error?.campos?.telefono} /> : null}
      </> : <p className="break-words text-sm text-neutral-600 dark:text-neutral-400">{usuario?.email}</p>}
      {operacion.tipo === "crear" || operacion.tipo === "clave" ? <Campo name="password"
        label={operacion.tipo === "crear" ? "Contraseña inicial" : "Nueva contraseña"} type="password" autoComplete="new-password"
        required minLength={8} ayuda="Mínimo 8 caracteres, una mayúscula y un símbolo."
        error={error?.campos?.password} /> : null}
      {operacion.tipo === "estado" ? <>
        <input type="hidden" name="activo" value={String(!usuario?.activo)} />
        <p>{usuario?.activo
          ? "El usuario dejará de poder ingresar. Sus datos se conservarán y podrás volver a habilitarlo."
          : "El usuario podrá volver a ingresar con su contraseña."}</p>
      </> : null}
      <ErrorFormulario mensaje={error?.message} />
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row">
        <button type="button" onClick={onCerrar} disabled={pendiente}
          className="rounded-full border border-neutral-300 px-6 py-3 text-sm font-medium disabled:opacity-50 dark:border-white/20">Cancelar</button>
        <button type="submit" disabled={pendiente} className={botonPrincipal}>{pendiente ? "Guardando…" : accion}</button>
      </div>
    </fetcher.Form>
  </Modal>;
}
