# BarberOs backend

API REST de BarberOs: Node.js, Express 5, TypeScript y PostgreSQL.

## Requisitos

- Node.js >= 24
- PostgreSQL 16+ (local o remoto)

## Instalación

```bash
npm install
```

## Configuración

Copia `.env.example` a `.env` y ajusta los valores:

```bash
cp .env.example .env
```

| Variable | Descripción | Default |
| --- | --- | --- |
| `NODE_ENV` | `development`, `test` o `production` | `development` |
| `PORT` | Puerto HTTP del servidor | `3000` |
| `DATABASE_URL` | Cadena de conexión a PostgreSQL | — (requerida) |
| `CORS_ORIGIN` | Origen permitido por CORS | `http://localhost:5173` |
| `JWT_SECRET` | Secreto aleatorio de al menos 32 caracteres | — (requerida) |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Credenciales del administrador inicial | — (requeridas para seed) |
| `SEED_BARBERO_EMAIL` / `SEED_BARBERO_PASSWORD` / `SEED_BARBERO_NOMBRE` | Barbero inicial; completar las tres o ninguna | — |

La base prevista es `barber_os`. El secreto y las credenciales solo deben guardarse en
`.env`, que está excluido de Git. No compartir `JWT_SECRET` con el frontend.

## Uso

```bash
# Aplicar migraciones SQL (la base debe existir)
npm run db:migrate

# Crear las cuentas internas configuradas en .env
npm run db:seed

# Desarrollo con recarga automática
npm run dev

# Verificación de tipos
npm run typecheck

# Compilar a dist/
npm run build

# Producción
npm start
```

Las migraciones de `db/migrations/` se aplican en orden, una transacción por archivo,
y quedan registradas en `schema_migrations`. Repetir el comando no reaplica archivos.
El seed tampoco duplica ni modifica cuentas existentes, incluidas sus contraseñas.
Para agregar otro barbero, cambiar las variables `SEED_BARBERO_*` y volver a ejecutarlo.

## Endpoints

### Autenticación

| Método | Ruta | Resultado |
| --- | --- | --- |
| `POST` | `/api/auth/register` | `201`: crea usuario cliente y ficha en una transacción, sin iniciar sesión |
| `POST` | `/api/auth/login` | `200`: devuelve `{ usuario }` y cookie de sesión |
| `POST` | `/api/auth/logout` | `204`: elimina la cookie |
| `GET` | `/api/auth/me` | `200`: devuelve `{ usuario }`; requiere sesión válida |

Registro:

```json
{
  "email": "cliente@example.com",
  "password": "UnaClave!2026",
  "nombre": "Cliente de ejemplo",
  "telefono": "+54 11 12345678"
}
```

Login: `{ "email": "cliente@example.com", "password": "UnaClave!2026", "recordarme": false }`.
`recordarme` es booleano y opcional. El perfil incluye `id`, `email`, `rol`, `nombre`
y `telefono`; los dos últimos pueden ser `null` según el rol.

- Email normalizado a minúsculas y único sin distinguir mayúsculas.
- Contraseña: mínimo 8 caracteres, una mayúscula, un símbolo y máximo 72 bytes UTF-8
  (límite de bcrypt). Hash bcrypt con 10 rondas.
- Cookie `barberos_sesion`: JWT HS256, `HttpOnly`, `SameSite=Lax`, `Path=/`,
  `Secure` en producción. Dura 1 día, o 7 con “Recordarme”; producción requiere HTTPS.
- El middleware consulta el rol y estado actual en la base en cada solicitud autenticada.
  También rechaza barberos cuya ficha esté inactiva. `autorizarRoles` queda disponible
  para proteger los futuros endpoints de administración y agenda.
- Errores: `400` datos inválidos, `401` credenciales/sesión inválidas, `403` cuenta
  desactivada o acceso denegado, `409` email duplicado. Formato:
  `{ "error": { "message": "...", "statusCode": 400, "campos": { "password": "..." } } }`.
- El registro público ignora cualquier rol recibido: siempre crea un cliente.
- Las respuestas de autenticación tienen `Cache-Control: no-store`.

El frontend usa loaders/actions de React Router: reenvía `Cookie` al backend y
propaga `Set-Cookie` al navegador al ingresar/salir. Configurar `VITE_API_URL`
en `frontend/.env` si el backend no está en `http://localhost:3000`
(ver `frontend/.env.example`). No se guarda el token en `localStorage`.
Las rutas son `/login`, `/registro`, `/cuenta`, `/barbero`, `/admin` y `/logout`
(solo un POST cierra sesión).

Límites de esta entrega: sin recuperación/verificación de email, cambio de contraseña,
refresh token ni límite de intentos (pendiente frente a fuerza bruta). Logout elimina
la cookie, pero no revoca una copia del JWT antes de su vencimiento.

### `GET /api/health`

Comprueba el estado del servicio y de la conexión a PostgreSQL (`SELECT 1`).

**200 — servicio y base de datos operativos**

```json
{
  "status": "ok",
  "database": "up",
  "latencyMs": 3,
  "uptime": 12.4,
  "timestamp": "2026-11-17T21:44:11.940Z"
}
```

**503 — base de datos no disponible**

```json
{
  "status": "degraded",
  "database": "down",
  "latencyMs": null,
  "uptime": 12.4,
  "timestamp": "2026-11-17T21:44:11.940Z",
  "error": "connection refused"
}
```

```bash
curl http://localhost:3000/api/health
```

### Rutas inexistentes

Cualquier ruta no registrada responde `404` con cuerpo JSON:

```json
{
  "error": {
    "message": "Route GET /api/nope not found",
    "statusCode": 404
  }
}
```

## Estructura

```
src/
├── index.ts                 # arranque HTTP y apagado ordenado
├── app.ts                   # factory de Express (middlewares y rutas)
├── config/env.ts            # carga y validación de variables de entorno
├── db/                      # pool, runner de migraciones y seed
├── middlewares/             # autenticación, roles, errores y 404
├── modules/auth/            # registro, login, logout y perfil
├── modules/health/          # rutas, controlador y servicio del healthcheck
├── routes/index.ts          # router raíz montado en /api
└── utils/app-error.ts       # error de aplicación con statusCode
```

Cada módulo nuevo vive en `src/modules/<dominio>/` con `*.routes.ts`, `*.controller.ts` y `*.service.ts`, y se registra en `src/routes/index.ts`.
