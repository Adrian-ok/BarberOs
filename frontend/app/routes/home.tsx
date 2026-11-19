import type { Route } from "./+types/home";
import { Link, useRouteLoaderData } from "react-router";
import type { loader } from "../root";
import { CabeceraSesion } from "../components/cabecera-sesion";

const pasos = [
  {
    numero: "01",
    titulo: "Elegí tu servicio",
    detalle: "Corte, barba o ambos, con la duración que necesitás.",
  },
  {
    numero: "02",
    titulo: "Elegí barbero y horario",
    detalle: "Mirá la disponibilidad real y quedate con el turno que te sirva.",
  },
  {
    numero: "03",
    titulo: "Llegá a tu hora",
    detalle: "Sin filas ni esperas: tu turno ya está reservado.",
  },
];

export function meta({}: Route.MetaArgs) {
  return [
    { title: "BarberOs — Reservá tu turno en línea" },
    {
      name: "description",
      content:
        "Reservá tu corte o arreglo de barba en BarberOs: elegí servicio, barbero y horario en menos de un minuto.",
    },
  ];
}

export default function Home() {
  const { usuario, panel } = useRouteLoaderData<typeof loader>("root") ?? { usuario: null, panel: null };
  return (
    <div className="min-h-screen bg-white text-neutral-900 dark:bg-gray-950 dark:text-stone-100">
      <main className="mx-auto w-full max-w-5xl px-6 pb-16 sm:px-8">
        <CabeceraSesion />

        <section className="pt-20 pb-20 sm:pt-32 sm:pb-28">
          <h1 className="max-w-3xl text-[3.25rem] leading-[0.95] font-semibold tracking-[-0.035em] text-balance sm:text-7xl lg:text-8xl">
            Tu corte, a tu hora.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-neutral-600 sm:mt-8 sm:text-lg dark:text-neutral-400">
            Reservá tu turno en BarberOs: elegí servicio, barbero y horario en
            menos de un minuto.
          </p>
          <div className="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
            <Link
              to={usuario && panel ? panel : "/login"}
              className="w-full rounded-full bg-blue-700 px-7 py-3.5 text-center text-sm font-medium text-white transition-colors hover:bg-blue-800 sm:w-auto dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Reservar turno
            </Link>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              {usuario ? "Entrá a tu panel. Las reservas llegan pronto." : "Ingresá a tu cuenta. Las reservas llegan pronto."}
            </p>
          </div>
        </section>

        <section
          aria-labelledby="como-funciona"
          className="border-t border-neutral-200 pt-14 dark:border-white/10"
        >
          <h2
            id="como-funciona"
            className="text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            Reservar es así de simple
          </h2>
          <ol className="mt-10 grid gap-10 sm:grid-cols-3 sm:gap-8">
            {pasos.map((paso) => (
              <li
                key={paso.numero}
                className="border-t border-neutral-200 pt-5 dark:border-white/10"
              >
                <span
                  aria-hidden="true"
                  className="text-xs font-medium tracking-wider tabular-nums text-blue-700 dark:text-blue-400"
                >
                  {paso.numero}
                </span>
                <h3 className="mt-3 text-base font-medium">{paso.titulo}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                  {paso.detalle}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <footer className="mt-20 border-t border-neutral-200 pt-8 text-sm text-neutral-500 dark:border-white/10 dark:text-neutral-400">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-medium text-neutral-900 dark:text-stone-100">
              BarberOs
            </span>
            <span>Lunes a sábado, 9:00–20:00</span>
            <span>© 2026 BarberOs</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
