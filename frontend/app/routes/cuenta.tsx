import { Form, Link } from "react-router";
import type { Route } from "./+types/cuenta";
import { homePorRol, requerirUsuario } from "../lib/sesion.server";
import { enlaceAuth } from "../components/pagina-auth";
import { PaginaAdmin } from "../components/pagina-admin";
import { PaginaBarbero } from "../components/pagina-barbero";
import { PaginaCliente } from "../components/pagina-cliente";

export function meta() { return [{ title: "Mi cuenta — BarberOs" }]; }
export async function loader({ request }: Route.LoaderArgs) {
  const usuario = await requerirUsuario(request);
  return { usuario, panel: homePorRol(usuario.rol) };
}

export default function Cuenta({ loaderData: { usuario, panel } }: Route.ComponentProps) {
  const roles = { cliente: "Cliente", barbero: "Barbero", administrador: "Administrador" };
  const contenido = (
    <div className="max-w-xl">
      <p className="mt-4 break-words text-neutral-600 dark:text-neutral-400">Hola, {usuario.nombre ?? usuario.email}.</p>
      <dl className="mt-10 divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-white/10 dark:border-white/10">
        {[
          ["Nombre", usuario.nombre ?? "—"],
          ["Email", usuario.email],
          ["Teléfono", usuario.telefono ?? "—"],
          ["Rol", roles[usuario.rol]],
        ].map(([label, value]) => <div key={label} className="grid gap-1 py-4 sm:grid-cols-[7rem_1fr] sm:gap-4">
          <dt className="text-sm text-neutral-600 dark:text-neutral-400">{label}</dt>
          <dd className="break-words font-medium">{value}</dd>
        </div>)}
      </dl>
      {usuario.rol === "barbero" ? <Link to={panel} className={`mt-6 inline-block ${enlaceAuth}`}>Ir a mi panel</Link> : null}
      <Form method="post" action="/logout" className="mt-8">
        <button className="rounded-full border border-neutral-300 px-6 py-3 text-sm font-medium hover:bg-neutral-100 dark:border-white/20 dark:hover:bg-white/10">Cerrar sesión</button>
      </Form>
    </div>
  );
  if (usuario.rol === "administrador") return <PaginaAdmin titulo="Mi cuenta">{contenido}</PaginaAdmin>;
  if (usuario.rol === "cliente") return <PaginaCliente titulo="Mi cuenta">{contenido}</PaginaCliente>;
  return <PaginaBarbero titulo="Mi cuenta">{contenido}</PaginaBarbero>;
}

