# MEMORY.md — BarberOs

## Estado actual

- React Router 8 SSR + Vite + Tailwind; Express 5 + TypeScript + `pg`: auth, administración y reservas.
- Base local `barber_os`: migraciones 001–004 aplicadas; incluye tabla `reservas` e índices de ocupación.
- `db:migrate` transaccional y repetible; `db:seed` crea cuentas de `.env` sin modificar existentes.
- Usuarios/servicios: gestión en modales y filtros; Barberos: ficha, servicios habilitados y jornada por día.
- Menú admin y menú cliente (Panel, Historial, Mi cuenta); logout solo en Mi cuenta.
- Reservas: alta transaccional, comprobante, historial paginado y detalle; sin correo.

## Decisiones (y por qué)

- Registro público solo cliente; luego login con email precargado, sin sesión automática.
- JWT HS256 en cookie HttpOnly `barberos_sesion`, SameSite=Lax; Secure/HTTPS en producción; 1 o 7 días.
- Contraseña: mínimo 8 caracteres, mayúscula y símbolo; máximo 72 bytes UTF-8 (bcrypt, 10 rondas).
- Backend consulta rol/estado actuales; ficha de barbero inactiva también bloquea acceso.
- Loaders/actions reenvían Cookie/Set-Cookie; `VITE_API_URL` default `http://localhost:3000`. JWT nunca en localStorage.
- Paneles `/cliente|barbero|admin`, `/cuenta` común; sin sesión → login, rol incorrecto → su panel.
- UI Inter, monocromo/azul, responsive, `lang="es"`; tema `.dark`/localStorage y script antiparpadeo.
- Sin eliminación/autodeshabilitación; estados de cuenta/barbero juntos; email reservado al desactivar.
- Paginación backend fija de 10; filtros con Filtrar/Enter y Limpiar, estado en URL, página ajustable.
- Servicios: nombre único incluso inactivo; precio ARS numeric(12,2)/API string; duración entera positiva, no múltiplo de 15.
- Barberos: rutas usan barberos.id, cuentas se gestionan en Usuarios; asignación inactiva se conserva.
- Jornadas: lunes=1 a sábado=6, 08:00–20:00 al minuto, sin solapes; vacío = Sin jornada; transacción por día/selección.
- Reserva: servicio → barbero → fecha/hora → revisión → resultado; selección en URL, dependencias se limpian.
- `/api/reservas`: opciones, alta, listado paginado (confirmadas futuras asc, resto desc) y `/:id`; solo cliente.
- Historial: tabla con fecha, hora, estado y «Ver detalle»; 10 por página.
- Ventana fija hoy + 6, Buenos Aires, cada 15 min; intervalo completo dentro de un tramo real y futuro.
- Se omiten domingos y hoy si no tiene horarios; quedan 5-6 fechas. `hoy` evita etiquetar mañana como «Hoy».
- Disponibilidad descuenta solapes del barbero Y cliente; `[inicio, fin)` permite turnos consecutivos.
- Alta READ COMMITTED: cuentas antes de perfiles; bloquea cliente → barbero → servicio y revalida.
- Precio original y fin se guardan; precio/duración cambiados desde revisión exigen confirmar valores nuevos.
- Comprobante por ID no consulta disponibilidad; recargar no duplica. Solo cancelada libera la franja.
- Detalle en `/cliente/historial/:id` conserva página; Cancelar/Reprogramar solo en confirmadas futuras, aún sin lógica (con aviso). El menú no aparece en el recorrido de reserva.

## Verificación y errores a evitar

- Typecheck/build correctos; pruebas API de reservas y listado (12 filas/2 páginas) y navegador en 320px sin desbordes.
- Reservas de prueba eliminadas por ID, catálogo restaurado y sin usuarios nuevos. Servidores cerrados.
- Futuros escritores deben respetar bloqueos: no hay exclusión SQL de solapes. API en `backend/README.md`.
- Escapar %, _ y barra inversa en búsqueda ILIKE; contar y paginar en la misma instantánea SQL.
- Validar redirectTo normalizado; al requerir sesión quitar `.data` y `_routes` internos para volver a la pantalla.
- PowerShell 5.1: sin `&&`; JS por stdin con escapes Unicode para evitar corrupción.
- pg requiere `connectionString` explícito; dotenv con path absoluto y override si falla por cwd.

## Pendiente

- Pendientes: lógica de Cancelar/Reprogramar, bloqueos, agenda y reservas por barbero/admin; sin correo.
- Sin recuperación/verificación de email, cambio de clave autogestionado ni refresh token; un JWT sobrevive a logout hasta expirar o desactivar la cuenta.
