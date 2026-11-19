import type { Route } from "./+types/barbero";
import { requerirRol } from "../lib/sesion.server";
import { PaginaAuth } from "../components/pagina-auth";
import { Link } from "react-router";

export function meta() { return [{ title: "Panel del barbero — BarberOs" }]; }
export async function loader({ request }: Route.LoaderArgs) {
  return { usuario: await requerirRol(request, "barbero") };
}
export default function Barbero() {
  return <PaginaAuth titulo="Panel del barbero" descripcion="Próximamente vas a poder gestionar tu agenda desde acá.">
    <Link to="/cuenta" className="underline underline-offset-4">Ver mi cuenta</Link>
  </PaginaAuth>;
}
