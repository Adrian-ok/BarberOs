import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("login", "routes/login.tsx"),
  route("registro", "routes/registro.tsx"),
  route("logout", "routes/logout.tsx"),
  route("cuenta", "routes/cuenta.tsx"),
  route("cliente", "routes/cliente.tsx"),
  route("cliente/reservar", "routes/cliente-reservar.tsx"),
  route("cliente/historial", "routes/cliente-historial.tsx"),
  route("cliente/historial/:id", "routes/cliente-reserva-detalle.tsx"),
  route("barbero", "routes/barbero.tsx"),
  route("barbero/agenda", "routes/barbero-agenda.tsx"),
  route("barbero/historial/:id?", "routes/barbero-historial.tsx"),
  route("barbero/historial/exportar", "routes/barbero-historial-exportar.ts"),
  route("barbero/reservas/:id", "routes/barbero-reserva-detalle.tsx"),
  route("admin", "routes/admin.tsx"),
  route("admin/usuarios", "routes/admin-usuarios.tsx"),
  route("admin/servicios", "routes/admin-servicios.tsx"),
  route("admin/barberos", "routes/admin-barberos.tsx"),
  route("admin/barberos/:id", "routes/admin-barbero-detalle.tsx"),
] satisfies RouteConfig;
