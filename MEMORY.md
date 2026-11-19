# MEMORY.md — BarberOs

## Estado actual

- Frontend React Router 8 SSR + Vite + Tailwind: home, autenticación, `/cuenta`,
  paneles `/cliente`, `/barbero`, `/admin`, `/admin/usuarios` y action POST `/logout`.
- Backend Express 5 + TypeScript + `pg`: healthcheck, `/api/auth/*` y `/api/usuarios`.
- Base local `barber_os`: tablas UUID `usuarios`, `clientes`, `barberos`; migración aplicada.
- `db:migrate` transaccional; `db:seed` crea cuentas internas. Repetibles; seed no modifica cuentas.
- Usuarios: altas, edición, contraseña y estado en modales; filtros nombre/email, rol y estado.
- Menú admin debajo de título/tema: Panel, Usuarios, Mi cuenta; logout solo en Mi cuenta.
- Endpoints documentados en `backend/README.md`; secretos solo en `.env` local.

## Decisiones (y por qué)

- Registro público solo cliente: email, contraseña, nombre y teléfono; después vuelve
  a login con “Cuenta creada” y email precargado, sin sesión automática.
- JWT HS256 en cookie `barberos_sesion`, HttpOnly, SameSite=Lax, Secure en producción;
  1 día sin Recordarme, 7 días con Recordarme; producción requiere HTTPS.
- Contraseña: mínimo 8 caracteres, una mayúscula, un símbolo; máximo 72 bytes UTF-8
  para evitar truncamiento de bcrypt. Hash con 10 rondas.
- Backend consulta estado y rol actuales en cada autenticación; ficha de barbero
  inactiva también bloquea acceso. Middleware `autorizarRoles` listo para nuevos módulos.
- Loaders/actions llaman al backend, reenvían Cookie y propagan Set-Cookie al ingresar/salir.
  `VITE_API_URL` usa `http://localhost:3000` por defecto. JWT nunca en localStorage.
- Paneles por rol: `/cliente`, `/barbero`, `/admin`; `/cuenta` compartida para datos personales.
- Acceso sin sesión vuelve a login; rol incorrecto vuelve a su panel.
- UI mantiene Inter, monocromo y azul, `lang="es"` y diseño responsive.
  `BotonTema` compartido usa `.dark` y localStorage["tema"]; script del root evita parpadeo.
- Roles fijos; campos existentes. Tabla también en móvil (scroll horizontal), acciones con iconos.
- Sin eliminación de usuarios ni autodeshabilitación. Barberos: ambos estados se
  actualizan juntos en transacción. Cuentas inactivas conservan su email reservado.
- Paginación backend fija de 10; filtros con Filtrar/Enter y Limpiar, estado en URL, página ajustable.

## Verificación y errores a evitar

- Typecheck/build de ambos correctos. Gestión: 84 comprobaciones previas; filtros/páginas: 34 API/SSR.
- Navegador: filtros combinados, Enter/Limpiar, historial/recarga, edición y última página vacía;
  tabla e iconos en móvil (320/390px) y escritorio, ambos temas. Fixtures retiradas; servidores cerrados.
- Escapar %, _ y barra inversa en búsqueda ILIKE; contar y paginar en la misma instantánea SQL.
- Validar redirectTo también después de normalizar: `/ruta/..//host` se vuelve `//host`.
- PowerShell 5.1 no admite `&&`; usar llamadas separadas. Al pasar JS por stdin,
  usar escapes Unicode para evitar que PowerShell altere caracteres de pruebas.

## Pendiente

- Reservas y resto de paneles. Sin recuperación/verificación de email ni cambio de
  contraseña autogestionado cliente/barbero. Sin límite de intentos por decisión explícita.
- Sin refresh token ni revocación individual: logout/cambio de contraseña no revocan copias
  del JWT; siguen válidas hasta expirar salvo desactivación de cuenta.
