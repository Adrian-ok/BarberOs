import type { Route } from "./+types/cliente";
import { requerirRol } from "../lib/sesion.server";
import { botonPrincipal } from "../components/pagina-auth";
import { Link } from "react-router";
import { PaginaCliente } from "../components/pagina-cliente";

export function meta() { return [{ title: "Panel del cliente — BarberOs" }]; }
export async function loader({ request }: Route.LoaderArgs) {
  return { usuario: await requerirRol(request, "cliente") };
}
export default function Cliente() {
  return <PaginaCliente titulo="Panel del cliente" descripcion="Elegí tu servicio, barbero y horario para reservar tu turno.">
    <Link to="/cliente/reservar" className={botonPrincipal}>Reservar turno</Link>
  </PaginaCliente>;
}
