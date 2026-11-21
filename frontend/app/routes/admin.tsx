import type { Route } from "./+types/admin";
import { requerirRol } from "../lib/sesion.server";
import { PaginaAdmin } from "../components/pagina-admin";
import { Link } from "react-router";

export function meta() { return [{ title: "Administración — BarberOs" }]; }
export async function loader({ request }: Route.LoaderArgs) {
  return { usuario: await requerirRol(request, "administrador") };
}
export default function Admin() {
  return <PaginaAdmin titulo="Panel de administración" descripcion="Gestioná cuentas, servicios y jornadas de los barberos desde el menú de administración.">
    <Link to="/admin/usuarios" className="inline-flex rounded-full bg-blue-700 px-6 py-3 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500">Administrar usuarios</Link>
  </PaginaAdmin>;
}
