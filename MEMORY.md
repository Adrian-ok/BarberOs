# MEMORY.md — BarberOs

Memoria del proyecto entre sesiones. Máximo ~50 líneas: resume o elimina lo que ya no
aporte.

## Estado actual

- Frontend: React Router 8 + Vite + Tailwind. La home (`frontend/app/routes/home.tsx`)
  es una landing mínima: hero "Tu corte, a tu hora.", tres pasos de reserva y footer.
  Botón "Reservar turno" deshabilitado con nota de "próximamente". La tarjeta de estado
  del servidor se retiró de la home. Incluye botón sol/luna para cambiar entre modo claro y
  oscuro, con persistencia en `localStorage`.
- Backend: estructura Express 5 + TypeScript + `pg` en `backend/`, con `GET /api/health`
  (200 si Postgres responde `SELECT 1`, 503 si no) y CORS para `http://localhost:5173`.
  Hoy el frontend no lo consume: no queda ninguna llamada al backend.

## Decisiones (y por qué)

- Backend ESM (`NodeNext`), `tsx` en desarrollo y `tsc` a `dist/` para producción; sin ORM,
  `pg` directo porque solo existe el healthcheck.
- Backend valida el entorno con Zod y no arranca si falta `DATABASE_URL`.
- Landing monocroma con acento `blue-700`/`blue-600` (coherente con el botón que usaba el
  healthcheck); el azul solo en botón y números de los pasos. Tipografía Inter ya cargada.
- Fondo y textos con variantes `dark:`; el tema se controla con la clase `.dark` en `<html>`
  (variante propia en `app.css`) y un botón sol/luna en el header de la home.
- Sin preferencia guardada se sigue el modo del sistema. El script inline de `root.tsx` lee
  `localStorage["tema"]` (`"claro"`/`"oscuro"`) antes del paint para evitar parpadeo; el botón
  alterna la clase y guarda la elección. Usa dos SVG con `hidden dark:block` en vez de estado
  de React para no romper la hidratación.
- `lang="es"` en `root.tsx`.
- El CTA deshabilitado usa estilo tenue azul en vez de `opacity-60` para mantener contraste
  AA y que se lea como inactivo, no como roto.
- Horarios del footer ("Lunes a sábado, 9:00–20:00") son de ejemplo.

## Aprendizajes y errores a evitar

- PowerShell 5.1 no admite `&&`; encadenar con `;` o llamadas separadas.
- El Postgres local (puerto 5432) usa una contraseña desconocida; para probar el camino 200 se
  levantó un clúster temporal con `initdb -A trust` en el puerto 5433 (ya eliminado).
- `tsx` funciona aunque npm 12 avise que bloqueó el script de instalación de `esbuild`.

## Próximos pasos

- Conectar el botón de reserva cuando exista el flujo (hoy es placeholder).
- Mover la URL del backend a variable de entorno (`VITE_API_URL`) cuando haya más llamadas.
- Crear la base `barberos` y las tablas/migraciones cuando exista el modelo de datos.
