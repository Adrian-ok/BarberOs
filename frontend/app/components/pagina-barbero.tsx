import type { ReactNode } from "react";
import { PaginaPanel, type EnlacePanel } from "./pagina-panel";

const menu: EnlacePanel[] = [
  { to: "/barbero", label: "Panel", end: true },
  { to: "/barbero/agenda", label: "Agenda" },
  { to: "/barbero/historial", label: "Historial" },
  { to: "/cuenta", label: "Mi cuenta" },
];

export function PaginaBarbero({ titulo, descripcion, children }: {
  titulo: string; descripcion?: string; children: ReactNode;
}) {
  return <PaginaPanel titulo={titulo} descripcion={descripcion} ariaMenu="Panel del barbero" menu={menu}>
    {children}
  </PaginaPanel>;
}
