import type { ReactNode } from "react";
import { Link, NavLink } from "react-router";
import { BotonTema } from "./boton-tema";

export interface EnlacePanel {
  to: string;
  label: string;
  end?: boolean;
}

export function PaginaPanel({ titulo, descripcion, ariaMenu, menu, children }: {
  titulo: string; descripcion?: string; ariaMenu: string; menu: EnlacePanel[]; children: ReactNode;
}) {
  return <div className="min-h-screen bg-white text-neutral-900 dark:bg-gray-950 dark:text-stone-100">
    <div className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
      <header className="pt-8 sm:pt-12">
        <Link to="/" className="text-lg font-semibold tracking-tight">BarberOs</Link>
        <div className="mt-8 flex items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{titulo}</h1>
          <BotonTema />
        </div>
        <nav aria-label={ariaMenu} className="mt-7 flex flex-wrap gap-x-6 border-b border-neutral-200 text-sm dark:border-white/15">
          {menu.map((enlace) => <NavLink key={enlace.to} to={enlace.to} end={enlace.end} className={({ isActive }) =>
            `border-b-2 px-1 py-3 font-medium ${isActive ? "border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400" : "border-transparent text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"}`}>
            {enlace.label}
          </NavLink>)}
        </nav>
      </header>
      <main className="pt-8">
        {descripcion ? <p className="mb-8 max-w-2xl text-neutral-600 dark:text-neutral-400">{descripcion}</p> : null}
        {children}
      </main>
    </div>
  </div>;
}
