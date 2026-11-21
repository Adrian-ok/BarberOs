# MEMORY.md — BarberOs

## Estado actual

- Frontend React Router 8 SSR + Vite + Tailwind: home, autenticación, `/cuenta`,
  paneles por rol, `/admin/usuarios`, `/admin/servicios` y action POST `/logout`.
- Backend Express 5 + TypeScript + `pg`: healthcheck, auth, usuarios y servicios.
- Base local `barber_os`: usuarios, clientes, barberos y servicios; migraciones 001/002 aplicadas.
- `db:migrate` transaccional y repetible; `db:seed` crea cuentas de `.env` sin modificar existentes.
- Usuarios: altas, edición, contraseña y estado en modales; filtros nombre/email, rol y estado.
- Servicios: catálogo sin asignación de barberos; alta, edición, desactivar/reactivar en modales.
- Menú debajo de título/tema: Panel, Usuarios, Servicios, Mi cuenta; logout solo en Mi cuenta.
- Endpoints documentados en `backend/README.md`; secretos solo en `.env` local.

## Decisiones (y por qué)

- Registro público solo cliente; luego login con email precargado, sin sesión automática.
- JWT HS256 en cookie `barberos_sesion`, HttpOnly, SameSite=Lax, Secure en producción;
  1 día sin Recordarme, 7 días con Recordarme; producción requiere HTTPS.
- Contraseña: mínimo 8 caracteres, una mayúscula, un símbolo; máximo 72 bytes UTF-8
  para evitar truncamiento de bcrypt. Hash con 10 rondas.
- Backend consulta rol/estado actuales; ficha de barbero inactiva también bloquea acceso.
- Loaders/actions llaman al backend, reenvían Cookie y propagan Set-Cookie al ingresar/salir.
  `VITE_API_URL` usa `http://localhost:3000` por defecto. JWT nunca en localStorage.
- Paneles por rol: `/cliente`, `/barbero`, `/admin`; `/cuenta` compartida para datos personales.
- Acceso sin sesión vuelve a login; rol incorrecto vuelve a su panel.
- UI Inter, monocromo/azul, responsive, `lang="es"`; tema `.dark`/localStorage y script antiparpadeo.
- Roles fijos; campos existentes. Tabla también en móvil (scroll horizontal), acciones con iconos.
- Sin eliminación de usuarios ni autodeshabilitación. Barberos: ambos estados se
  actualizan juntos en transacción. Cuentas inactivas conservan su email reservado.
- Paginación backend fija de 10; filtros con Filtrar/Enter y Limpiar, estado en URL, página ajustable.
- Servicios: nombre único incluso inactivo; precio ARS numeric(12,2), API string decimal;
  duración entera positiva (no múltiplos de 15). Listado por nombre, filtros nombre/estado.

## Verificación y errores a evitar

- Typecheck/build correctos. Usuarios: 118 comprobaciones previas; servicios: 80 API/SSR.
- Navegador: modales, filtros, precios, duplicados, estado, paginación y última página vacía;
  tabla móvil 320/390px y escritorio, ambos temas, teclado. Fixtures retiradas; servidores cerrados.
- Escapar %, _ y barra inversa en búsqueda ILIKE; contar y paginar en la misma instantánea SQL.
- Validar redirectTo también después de normalizar: `/ruta/..//host` se vuelve `//host`.
- PowerShell 5.1: sin `&&`; JS por stdin con escapes Unicode para evitar corrupción.
- pg requiere `connectionString` explícito; dotenv con path absoluto y override si falla por cwd.

## Pendiente

- Reservas y resto de paneles. Sin recuperación/verificación de email ni cambio de
  contraseña autogestionado cliente/barbero. Sin límite de intentos por decisión explícita.
- Sin refresh token ni revocación individual: logout/cambio de contraseña no revocan copias
  del JWT; siguen válidas hasta expirar salvo desactivación de cuenta.
