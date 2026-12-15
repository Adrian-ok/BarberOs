import { useState, type InputHTMLAttributes, type ReactNode } from "react";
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

export function Campo({ label, error, ayuda, name, type, ...props }: InputHTMLAttributes<HTMLInputElement> & {
  name: string; label: string; error?: string; ayuda?: string;
}) {
  const [visible, setVisible] = useState(false);
  const esClave = type === "password";
  const accion = visible ? "Ocultar contraseña" : "Mostrar contraseña";
  const descripcion = [ayuda ? `${name}-ayuda` : "", error ? `${name}-error` : ""].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={name} className="mb-2 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input {...props} id={name} name={name} type={esClave && visible ? "text" : type}
          aria-invalid={Boolean(error)} aria-describedby={descripcion || undefined}
          className={`w-full rounded-xl border border-neutral-300 bg-white py-3 pl-4 text-base outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/20 aria-invalid:border-red-600 dark:border-white/20 dark:bg-gray-950 dark:focus:border-blue-400 dark:focus:ring-blue-400/20 ${esClave ? "pr-12 [&::-ms-reveal]:hidden" : "pr-4"}`} />
        {esClave && (
          <button type="button" aria-label={accion} title={accion} aria-controls={name}
            onClick={() => setVisible(anterior => !anterior)}
            className="absolute inset-y-1 right-1 flex w-11 items-center justify-center rounded-lg text-neutral-600 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-blue-700 dark:text-neutral-400 dark:hover:text-white dark:focus-visible:outline-blue-400">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {visible && <path d="m3 3 18 18" />}
            </svg>
          </button>
        )}
      </div>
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
