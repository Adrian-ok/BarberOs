import type { ReactNode } from "react";
import { PaginaPanel, type EnlacePanel } from "./pagina-panel";

const menu: EnlacePanel[] = [
  { to: "/cliente", label: "Panel", end: true },
  { to: "/cliente/historial", label: "Historial" },
  { to: "/cuenta", label: "Mi cuenta" },
];

export function PaginaCliente({ titulo, descripcion, children }: {
  titulo: string; descripcion?: string; children: ReactNode;
}) {
  return <PaginaPanel titulo={titulo} descripcion={descripcion} ariaMenu="Cuenta de cliente" menu={menu}>
    {children}
  </PaginaPanel>;
}
