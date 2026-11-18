import { data, Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/registro";
import { api, errorApi } from "../lib/api.server";
import { requerirAnonimo } from "../lib/sesion.server";
import { botonPrincipal, Campo, enlaceAuth, ErrorFormulario, PaginaAuth } from "../components/pagina-auth";

export function meta() { return [{ title: "Crear cuenta — BarberOs" }]; }

export async function loader({ request }: Route.LoaderArgs) {
  await requerirAnonimo(request);
  return { redirectTo: new URL(request.url).searchParams.get("redirectTo") ?? "" };
}

export async function action({ request }: Route.ActionArgs) {
  await requerirAnonimo(request);
  const form = await request.formData();
  const valores = {
    nombre: String(form.get("nombre") ?? ""),
    email: String(form.get("email") ?? ""),
    telefono: String(form.get("telefono") ?? ""),
  };
  const response = await api(request, "/auth/register", { ...valores, password: String(form.get("password") ?? "") });
  if (!response.ok) return data({ error: await errorApi(response), valores }, { status: response.status });
  const params = new URLSearchParams({ creada: "1", email: valores.email.trim().toLowerCase() });
  const redirectTo = String(form.get("redirectTo") ?? "");
  if (redirectTo) params.set("redirectTo", redirectTo);
  return redirect(`/login?${params}`);
}

export default function Registro({ loaderData, actionData }: Route.ComponentProps) {
  const pendiente = useNavigation().state !== "idle";
  const campos = actionData?.error.campos;
  const query = loaderData.redirectTo ? `?${new URLSearchParams({ redirectTo: loaderData.redirectTo })}` : "";
  return (
    <PaginaAuth titulo="Tu próxima visita empieza acá." descripcion="Creá tu cuenta de cliente en BarberOs.">
      <Form method="post" className="space-y-5">
        <input type="hidden" name="redirectTo" value={loaderData.redirectTo} />
        <Campo name="nombre" label="Nombre completo" autoComplete="name" required minLength={2} maxLength={120} defaultValue={actionData?.valores.nombre} error={campos?.nombre} />
        <Campo name="email" label="Email" type="email" autoComplete="email" required maxLength={254} defaultValue={actionData?.valores.email} error={campos?.email} />
        <Campo name="telefono" label="Teléfono" type="tel" autoComplete="tel" required maxLength={30} defaultValue={actionData?.valores.telefono} error={campos?.telefono} />
        <Campo name="password" label="Contraseña" type="password" autoComplete="new-password" required minLength={8} ayuda="Mínimo 8 caracteres, una mayúscula y un símbolo." error={campos?.password} />
        <ErrorFormulario mensaje={actionData?.error.message} />
        <button disabled={pendiente} className={botonPrincipal}>{pendiente ? "Creando cuenta…" : "Crear cuenta"}</button>
      </Form>
      <p className="mt-8 text-sm text-neutral-600 dark:text-neutral-400">¿Ya tenés cuenta? <Link to={`/login${query}`} className={enlaceAuth}>Ingresá</Link></p>
    </PaginaAuth>
  );
}
