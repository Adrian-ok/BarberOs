# MEMORY.md — BarberOs

## Estado actual

- Frontend React Router 8 SSR + Vite + Tailwind: home, `/login`, `/registro`, `/cuenta`,
  paneles `/cliente`, `/barbero` y `/admin`, y action POST `/logout`.
- Home con header de sesión y CTA a login o al panel del rol; las reservas siguen pendientes.
- Backend Express 5 + TypeScript + `pg`: healthcheck y `/api/auth/register|login|logout|me`.
- Base local `barber_os` accesible con `backend/.env`; migración inicial aplicada.
- Tablas UUID: `usuarios`, `clientes`, `barberos`; historial `schema_migrations`.
- `npm run db:migrate` aplica SQL por transacción; `npm run db:seed` crea cuentas internas.
  Ambos son repetibles. Seed nunca modifica cuentas existentes.
- Admin y barbero de desarrollo creados; credenciales y JWT_SECRET solo en el `.env` local.
- Documentación de entorno, scripts y endpoints en `backend/README.md`; ejemplo de URL
  del backend en `frontend/.env.example`.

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
- Login y accesos redirigen por rol a su panel: cliente `/cliente`, barbero `/barbero`,
  admin `/admin`; `/cuenta` queda como datos personales para cualquier rol.
- Acceso sin sesión vuelve a login; rol incorrecto vuelve a su panel.
- UI mantiene Inter, monocromo y azul, `lang="es"` y diseño responsive.
  `BotonTema` compartido usa `.dark` y localStorage["tema"]; script del root evita parpadeo.
- Solo se añadieron los @types aprobados de cookie-parser y jsonwebtoken.

## Verificación y errores a evitar

- Typecheck y build de ambos proyectos correctos; pruebas HTTP de auth/SSR/roles/cookies,
  validación, duplicados, JWT inválido/vencido y desactivación. Navegador: registro,
  login, logout, protección de rutas, móvil/escritorio y claro/oscuro. Fixtures eliminadas.
- Validar redirectTo también después de normalizar: `/ruta/..//host` se vuelve `//host`.
- PowerShell 5.1 no admite `&&`; usar llamadas separadas. Al pasar JS por stdin,
  usar escapes Unicode para evitar que PowerShell altere caracteres de pruebas.
- `tsx` funciona aunque npm avise que bloqueó el script de instalación de esbuild.

## Pendiente

- Reservas y funcionalidad de paneles. Sin gestión de usuarios, recuperación/cambio de
  contraseña ni verificación de email. Sin límite de intentos por decisión explícita.
- Sin refresh token ni revocación individual: logout borra la cookie; una copia del JWT
  sigue válida hasta expirar salvo desactivación de cuenta.
