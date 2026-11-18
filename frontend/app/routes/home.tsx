import type { Route } from "./+types/home";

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
  return (
    <div className="min-h-screen bg-white text-neutral-900 dark:bg-gray-950 dark:text-stone-100">
      <main className="mx-auto w-full max-w-5xl px-6 pb-16 sm:px-8">
        <header className="flex items-center justify-between pt-10 sm:pt-14">
          <span className="text-lg font-semibold tracking-tight">BarberOs</span>
          <BotonTema />
        </header>

        <section className="pt-20 pb-20 sm:pt-32 sm:pb-28">
          <h1 className="max-w-3xl text-[3.25rem] leading-[0.95] font-semibold tracking-[-0.035em] text-balance sm:text-7xl lg:text-8xl">
            Tu corte, a tu hora.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-neutral-600 sm:mt-8 sm:text-lg dark:text-neutral-400">
            Reservá tu turno en BarberOs: elegí servicio, barbero y horario en
            menos de un minuto.
          </p>
          <div className="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
            <button
              type="button"
              disabled
              className="w-full rounded-full border border-transparent bg-blue-700 px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:border-blue-700/25 disabled:bg-blue-700/10 disabled:text-blue-800 sm:w-auto dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:border-blue-400/25 dark:disabled:bg-blue-400/10 dark:disabled:text-blue-300"
            >
              Reservar turno
            </button>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              Reservas en línea disponibles próximamente.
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

function BotonTema() {
  function alternarTema() {
    const oscuro = document.documentElement.classList.toggle("dark");

    try {
      localStorage.setItem("tema", oscuro ? "oscuro" : "claro");
    } catch {
      // Si el navegador bloquea el almacenamiento, el cambio dura solo la sesión.
    }
  }

  return (
    <button
      type="button"
      onClick={alternarTema}
      aria-label="Cambiar entre modo claro y oscuro"
      title="Cambiar tema"
      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 focus-visible:outline-none dark:border-white/15 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white dark:focus-visible:ring-blue-400 dark:focus-visible:ring-offset-gray-950"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 dark:hidden"
      >
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="hidden h-4 w-4 dark:block"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
    </button>
  );
}
