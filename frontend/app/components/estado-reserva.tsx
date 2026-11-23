import type { ComprobanteReserva } from "../lib/api.server";

const etiquetas: Record<ComprobanteReserva["estado"], string> = {
  confirmada: "Confirmada", atendida: "Atendida", cancelada: "Cancelada", ausente: "Ausente",
};

const estilos: Record<ComprobanteReserva["estado"], string> = {
  confirmada: "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  atendida: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  cancelada: "bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300",
  ausente: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
};

export function EstadoReserva({ estado }: { estado: ComprobanteReserva["estado"] }) {
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${estilos[estado]}`}>
    {etiquetas[estado]}
  </span>;
}
