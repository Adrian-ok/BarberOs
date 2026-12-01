import type { ReactNode } from "react";
import { PaginaPanel, type EnlacePanel } from "./pagina-panel";

const menu: EnlacePanel[] = [
  { to: "/admin", label: "Panel", end: true },
  { to: "/admin/agenda", label: "Agenda" },
  { to: "/admin/historial", label: "Historial" },
  { to: "/admin/usuarios", label: "Usuarios" },
  { to: "/admin/servicios", label: "Servicios" },
  { to: "/admin/barberos", label: "Barberos" },
  { to: "/cuenta", label: "Mi cuenta" },
];

export function PaginaAdmin({ titulo, descripcion, children }: {
  titulo: string; descripcion?: string; children: ReactNode;
}) {
  return <PaginaPanel titulo={titulo} descripcion={descripcion} ariaMenu="Administración" menu={menu}>
    {children}
  </PaginaPanel>;
}
