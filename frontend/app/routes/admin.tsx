import type { Route } from "./+types/admin";
import { requerirRol } from "../lib/sesion.server";
import { PaginaAuth } from "../components/pagina-auth";
import { Form, Link } from "react-router";

export function meta() { return [{ title: "Administración — BarberOs" }]; }
export async function loader({ request }: Route.LoaderArgs) {
  return { usuario: await requerirRol(request, "administrador") };
}
export default function Admin() {
  return <PaginaAuth titulo="Panel de administración" descripcion="Las herramientas de administración estarán disponibles próximamente.">
    <Link to="/cuenta" className="underline underline-offset-4">Ver mi cuenta</Link>
    <Form method="post" action="/logout" className="mt-8">
      <button className="rounded-full border border-neutral-300 px-6 py-3 text-sm dark:border-white/20">Cerrar sesión</button>
    </Form>
  </PaginaAuth>;
}
