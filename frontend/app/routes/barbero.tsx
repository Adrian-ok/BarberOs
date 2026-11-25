import type { Route } from "./+types/barbero";
import { requerirRol } from "../lib/sesion.server";
import { PaginaBarbero } from "../components/pagina-barbero";
import { Link } from "react-router";

export function meta() { return [{ title: "Panel del barbero — BarberOs" }]; }
export async function loader({ request }: Route.LoaderArgs) {
  return { usuario: await requerirRol(request, "barbero") };
}
export default function Barbero() {
  return <PaginaBarbero titulo="Panel del barbero" descripcion="Consultá los turnos de tu jornada.">
    <Link to="/barbero/agenda" className="font-medium text-blue-700 underline underline-offset-4 dark:text-blue-400">Ver mi agenda</Link>
  </PaginaBarbero>;
}
