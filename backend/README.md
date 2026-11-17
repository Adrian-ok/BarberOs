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

## Uso

```bash
# Desarrollo con recarga automática
npm run dev

# Verificación de tipos
npm run typecheck

# Compilar a dist/
npm run build

# Producción
npm start
```

## Endpoints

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
├── db/pool.ts               # pool de PostgreSQL y helper query()
├── middlewares/             # manejo de errores y 404
├── modules/health/          # rutas, controlador y servicio del healthcheck
├── routes/index.ts          # router raíz montado en /api
└── utils/app-error.ts       # error de aplicación con statusCode
```

Cada módulo nuevo vive en `src/modules/<dominio>/` con `*.routes.ts`, `*.controller.ts` y `*.service.ts`, y se registra en `src/routes/index.ts`.
