# MEMORY.md — BarberOs

## Estado actual

- Frontend React Router 8 SSR + Vite + Tailwind: home, autenticación, `/cuenta`,
  paneles por rol, `/admin/usuarios|servicios|barberos`, ficha de barbero y POST `/logout`.
- Backend Express 5 + TypeScript + `pg`: healthcheck, auth, usuarios, servicios y barberos.
- Base local `barber_os`: migraciones 001/002/003 aplicadas; relaciones barbero/servicio y jornadas.
- `db:migrate` transaccional y repetible; `db:seed` crea cuentas de `.env` sin modificar existentes.
- Usuarios: altas, edición, contraseña y estado en modales; filtros nombre/email, rol y estado.
- Servicios: catálogo en modales; Barberos: ficha, servicios habilitados y edición de jornada por día.
- Menú debajo de título/tema: Panel, Usuarios, Servicios, Barberos, Mi cuenta; logout solo en Mi cuenta.
- Endpoints documentados en `backend/README.md`; secretos solo en `.env` local.

## Decisiones (y por qué)

- Registro público solo cliente; luego login con email precargado, sin sesión automática.
- JWT HS256 en cookie HttpOnly `barberos_sesion`, SameSite=Lax; Secure/HTTPS en producción; 1 o 7 días.
- Contraseña: mínimo 8 caracteres, mayúscula y símbolo; máximo 72 bytes UTF-8 (bcrypt, 10 rondas).
- Backend consulta rol/estado actuales; ficha de barbero inactiva también bloquea acceso.
- Loaders/actions llaman al backend, reenvían Cookie y propagan Set-Cookie al ingresar/salir.
  `VITE_API_URL` usa `http://localhost:3000` por defecto. JWT nunca en localStorage.
- Paneles por rol: `/cliente`, `/barbero`, `/admin`; `/cuenta` compartida para datos personales.
- Acceso sin sesión vuelve a login; rol incorrecto vuelve a su panel.
- UI Inter, monocromo/azul, responsive, `lang="es"`; tema `.dark`/localStorage y script antiparpadeo.
- Roles fijos; campos existentes. Tabla también en móvil (scroll horizontal), acciones con iconos.
- Sin eliminación/autodeshabilitación; estados de cuenta/barbero juntos; email reservado al desactivar.
- Paginación backend fija de 10; filtros con Filtrar/Enter y Limpiar, estado en URL, página ajustable.
- Servicios: nombre único incluso inactivo; precio ARS numeric(12,2), API string decimal;
  duración entera positiva (no múltiplos de 15). Listado por nombre, filtros nombre/estado.
- Barberos: rutas usan barberos.id, cuentas se gestionan en Usuarios; asignación inactiva se conserva.
- Jornadas: lunes=1 a sábado=6, 08:00–20:00 al minuto, sin solapes; vacío = Sin jornada.
- Guardado transaccional por barbero; reemplaza solo un día o selección, nunca toda la semana.

## Verificación y errores a evitar

- Typecheck/build correctos. Usuarios: 118 comprobaciones; servicios: 80; barberos: 101 API/SSR.
- Navegador: servicios asignados/inactivos, tramos, error de solape sin perder días, Sin jornada,
  filtros/historial, tabla móvil 320/390px, temas y teclado. Datos restaurados; servidores cerrados.
- Escapar %, _ y barra inversa en búsqueda ILIKE; contar y paginar en la misma instantánea SQL.
- Validar redirectTo después de normalizar: `/ruta/..//host` se vuelve `//host`.
- PowerShell 5.1: sin `&&`; JS por stdin con escapes Unicode para evitar corrupción.
- pg requiere `connectionString` explícito; dotenv con path absoluto y override si falla por cwd.

## Pendiente

- Reservas/bloqueos y disponibilidad pendientes. Sin recuperación/verificación de email,
  cambio de contraseña autogestionado cliente/barbero ni límite de intentos (decisión explícita).
- Sin refresh token ni revocación individual: logout/cambio de contraseña no revocan copias
  del JWT; siguen válidas hasta expirar salvo desactivación de cuenta.
