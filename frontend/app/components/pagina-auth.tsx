import type { InputHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";
import { BotonTema } from "./boton-tema";

export const botonPrincipal = "inline-flex w-full items-center justify-center rounded-full bg-blue-700 px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500";
export const enlaceAuth = "font-medium text-blue-700 underline underline-offset-4 dark:text-blue-400";

export function PaginaAuth({ titulo, descripcion, children }: {
  titulo: string; descripcion: string; children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-white text-neutral-900 dark:bg-gray-950 dark:text-stone-100">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 pt-8 sm:px-8 sm:pt-14">
        <Link to="/" className="text-lg font-semibold tracking-tight">BarberOs</Link>
        <BotonTema />
      </header>
      <main className="mx-auto w-full max-w-md px-6 pt-14 pb-16 sm:pt-20">
        <h1 className="text-4xl leading-tight font-semibold tracking-[-0.035em]">{titulo}</h1>
        <p className="mt-3 mb-8 leading-relaxed text-neutral-600 dark:text-neutral-400">{descripcion}</p>
        {children}
      </main>
    </div>
  );
}

export function Campo({ label, error, ayuda, name, ...props }: InputHTMLAttributes<HTMLInputElement> & {
  name: string; label: string; error?: string; ayuda?: string;
}) {
  const descripcion = [ayuda ? `${name}-ayuda` : "", error ? `${name}-error` : ""].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={name} className="mb-2 block text-sm font-medium">{label}</label>
      <input {...props} id={name} name={name} aria-invalid={Boolean(error)} aria-describedby={descripcion || undefined}
        className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/20 aria-invalid:border-red-600 dark:border-white/20 dark:bg-gray-950 dark:focus:border-blue-400 dark:focus:ring-blue-400/20" />
      {ayuda ? <p id={`${name}-ayuda`} className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">{ayuda}</p> : null}
      {error ? <p id={`${name}-error`} className="mt-2 text-sm text-red-700 dark:text-red-400">{error}</p> : null}
    </div>
  );
}

export function ErrorFormulario({ mensaje }: { mensaje?: string }) {
  return <div aria-live="polite" aria-atomic="true">
    {mensaje ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-400/25 dark:bg-red-950/30 dark:text-red-300">{mensaje}</p> : null}
  </div>;
}
