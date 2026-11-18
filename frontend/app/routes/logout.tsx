import { redirect } from "react-router";
import type { Route } from "./+types/logout";
import { api, headersSesion } from "../lib/api.server";

export function loader() { return redirect("/"); }

export async function action({ request }: Route.ActionArgs) {
  const response = await api(request, "/auth/logout", {});
  const headers = headersSesion(response);
  if (!response.ok) {
    // Permite salir también cuando el backend no está disponible.
    headers.append("Set-Cookie", `barberos_sesion=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${import.meta.env.PROD ? "; Secure" : ""}`);
  }
  return redirect("/", { headers });
}
