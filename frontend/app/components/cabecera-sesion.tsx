import { Form, Link, useRouteLoaderData } from "react-router";
import type { loader } from "../root";
import { BotonTema } from "./boton-tema";

export function CabeceraSesion() {
  const { usuario } = useRouteLoaderData<typeof loader>("root") ?? { usuario: null };
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 pt-8 sm:pt-14">
      <Link to="/" className="text-lg font-semibold tracking-tight">BarberOs</Link>
      <nav aria-label="Navegación principal" className="flex items-center gap-4 text-sm">
        {usuario ? (
          <>
            <Link to="/cuenta" className="hover:underline">Mi cuenta</Link>
            <Form method="post" action="/logout">
              <button className="cursor-pointer text-neutral-600 hover:underline dark:text-neutral-400">Salir</button>
            </Form>
          </>
        ) : <Link to="/login" className="hover:underline">Ingresar</Link>}
        <BotonTema />
      </nav>
    </header>
  );
}
