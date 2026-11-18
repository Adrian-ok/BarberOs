import { data, Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/login";
import { api, errorApi, headersSesion, type Usuario } from "../lib/api.server";
import { homePorRol, redirectSeguro, requerirAnonimo } from "../lib/sesion.server";
import { botonPrincipal, Campo, enlaceAuth, ErrorFormulario, PaginaAuth } from "../components/pagina-auth";

export function meta() { return [{ title: "Ingresar — BarberOs" }]; }

export async function loader({ request }: Route.LoaderArgs) {
  await requerirAnonimo(request);
  const params = new URL(request.url).searchParams;
  return { email: params.get("email") ?? "", creada: params.get("creada") === "1", redirectTo: params.get("redirectTo") ?? "" };
}

export async function action({ request }: Route.ActionArgs) {
  await requerirAnonimo(request);
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const recordarme = form.get("recordarme") === "on";
  const response = await api(request, "/auth/login", { email, password: String(form.get("password") ?? ""), recordarme });
  if (!response.ok) return data({ error: await errorApi(response), email, recordarme }, { status: response.status });
  const { usuario } = await response.json() as { usuario: Usuario };
  return redirect(redirectSeguro(String(form.get("redirectTo") ?? ""), homePorRol(usuario.rol)), { headers: headersSesion(response) });
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const pendiente = useNavigation().state !== "idle";
  const query = loaderData.redirectTo ? `?${new URLSearchParams({ redirectTo: loaderData.redirectTo })}` : "";
  return (
    <PaginaAuth titulo="Volvé a tu cuenta." descripcion="Ingresá con tu email y contraseña.">
      {loaderData.creada ? <p role="status" className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:border-blue-400/25 dark:bg-blue-950/30 dark:text-blue-200">Cuenta creada. Ingresá con tu contraseña.</p> : null}
      <Form method="post" className="space-y-5">
        <input type="hidden" name="redirectTo" value={loaderData.redirectTo} />
        <Campo name="email" label="Email" type="email" autoComplete="email" required maxLength={254} defaultValue={actionData?.email ?? loaderData.email} error={actionData?.error.campos?.email} />
        <Campo name="password" label="Contraseña" type="password" autoComplete="current-password" required error={actionData?.error.campos?.password} />
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="recordarme" defaultChecked={actionData?.recordarme ?? false} className="h-4 w-4 accent-blue-700 dark:accent-blue-500" />
          Recordarme durante 7 días
        </label>
        <ErrorFormulario mensaje={actionData?.error.message} />
        <button disabled={pendiente} className={botonPrincipal}>{pendiente ? "Ingresando…" : "Ingresar"}</button>
      </Form>
      <p className="mt-8 text-sm text-neutral-600 dark:text-neutral-400">¿Todavía no tenés cuenta? <Link to={`/registro${query}`} className={enlaceAuth}>Registrate</Link></p>
    </PaginaAuth>
  );
}
