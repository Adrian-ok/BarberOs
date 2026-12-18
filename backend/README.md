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
Las rutas son `/login`, `/registro`, `/cuenta`, `/cliente`, `/barbero`, `/admin`,
`/admin/usuarios`, `/admin/servicios`, `/admin/barberos`, `/admin/barberos/:id` y `/logout`
(solo un POST cierra sesión). El acceso para cerrar sesión está únicamente en Mi cuenta.

Límites de esta entrega: sin recuperación/verificación de email, cambio de contraseña
autogestionado para clientes/barberos, refresh token ni límite de intentos.
Logout elimina la cookie, pero no revoca una copia del JWT antes de su vencimiento.
El cambio administrativo de contraseña tampoco revoca sesiones existentes.

### Panel del barbero

`GET /api/barbero/panel?periodo=hoy|semana|mes` requiere sesión de barbero.
`fecha` (opcional, `YYYY-MM-DD`) indica el día de referencia en Buenos Aires;
por defecto es hoy y no admite fechas futuras. `periodo=hoy` consulta un día;
la semana va de lunes a domingo y el mes va del primer al último día.
Devuelve `desde` y `hasta` inclusivos y las fechas de referencia `anterior` y
`siguiente` (`null` cuando no se puede navegar en esa dirección). También
devuelve `atenciones` (total, con reserva y sin reserva), `cobros` (total y por medio de pago, como importes
decimales en ARS), `ausencias` y `cancelaciones`. Los cobros siguen la fecha de
atención; los estados de las reservas siguen el inicio programado.

`turno` es la reserva confirmada propia en curso o la próxima, incluso si
queda fuera del período elegido. Es `null` si no hay ninguna.

### Panel del administrador

`GET /api/barberos/panel?periodo=hoy|semana|mes` requiere sesión de administrador
y usa los mismos períodos y fechas de referencia que el panel del barbero.
Devuelve `desde`, `hasta`, `anterior`, `siguiente`, `atenciones`, `cobros`, `reservas` por estado (incluye
canceladas), `porBarbero` por importe descendente y `barberosHabilitados` actuales.
El desglose histórico incluye a los barberos actualmente inactivos si atendieron
en el período. Los importes se devuelven como cadenas decimales en ARS.

### Agenda del administrador

`GET /api/barberos/opciones-agenda` devuelve los barberos activos con cuenta habilitada
(`[{ id, nombre }]`). Sin selección, el frontend solo solicita estas opciones.
`GET /api/barberos/:barberoId/agenda` acepta `fecha` y `vista` como la agenda personal.

Para crear una reserva, usar `GET /api/barberos/:barberoId/reservas/clientes`,
`GET /api/barberos/:barberoId/reservas/opciones` y `POST /api/barberos/:barberoId/reservas`.
Para atenciones sin reserva, usar `GET /api/barberos/:barberoId/atenciones/opciones`
y `POST /api/barberos/:barberoId/atenciones`. Los cuerpos, plazos y avisos son los
mismos que en la agenda personal. El barbero se toma de la ruta y el autor de la
sesión administrativa. Reutilizar una solicitud de atención para otro barbero devuelve 409.

Bajo `/api/barberos/:barberoId/reservas/:id` se puede consultar el detalle (`GET`),
obtener `/opciones-reprogramacion` (`GET`) y confirmar `/atencion`, `/cancelar`,
`/ausencia` o `/reprogramar` (`POST`). Se aplican los mismos cuerpos, plazos y
controles de revisión que en la agenda del barbero. Estas rutas requieren rol
administrador y la reserva debe pertenecer al barbero seleccionado. La atención
y el cobro se imputan a ese barbero, con el administrador como autor del registro.

### Agenda del barbero

`GET /api/barbero/agenda?fecha=AAAA-MM-DD&vista=dia|semana` requiere sesión de
barbero. Por defecto devuelve el día actual; la semana empieza
el lunes. Incluye la jornada semanal y los turnos propios del período con
cliente, servicio, estado, fecha, inicio y fin. Excluye reservas canceladas.
No acepta un identificador de barbero ni modifica reservas.

`bloqueos` contiene los intervalos propios que cruzan el período consultado, con
`id`, `inicio`, `fin` efectivo y `puede_levantar`. Las fechas y horas de bloqueo se
expresan como `AAAA-MM-DDTHH:mm`, con fin exclusivo.

- `POST /api/barbero/bloqueos/vista-previa` recibe `{ inicio, fin }` y devuelve
  `previa` con el período, las reservas confirmadas afectadas y su `revision`.
- `POST /api/barbero/bloqueos` recibe `{ inicio, fin, revision }`. Crea el bloqueo
  y cancela las reservas revisadas con motivo «Ausencia / cierre». Si la lista
  cambió, devuelve `409` con la nueva `previa`; si el período dejó de ser válido,
  devuelve el motivo sin aplicar cambios. No se cancelan turnos iniciados.
- `POST /api/barbero/bloqueos/:id/levantar` libera la parte futura del intervalo
  sin reactivar reservas. No se modifican los horarios laborales semanales.

`GET /api/barbero/reservas/:id` consulta el detalle de un turno asignado al
barbero autenticado: cliente, servicio, horario, duración reservada, precio de
referencia y estado. Incluye `cliente_telefono` de la ficha y `cliente_email` de
su cuenta, mostrados como enlaces `tel:` y `mailto:` debajo del nombre del cliente.
Devuelve `404` para IDs inválidos, turnos ajenos o cancelados.
La pantalla `/barbero/reservas/:id` conserva fecha/vista de la agenda en la URL.
En reservas confirmadas permite registrar atención/cobro, reprogramar, cancelar y
marcar ausencia en modales. Reprogramar y cancelar se deshabilitan cuando el turno
ya comenzó; marcar ausencia se habilita 10 minutos después de su inicio.
El detalle incluye `servicio_reservado_id`, `inicio`, `revision`, `puede_cancelar`,
`puede_marcar_ausencia` y las opciones `servicios` (original más servicios activos
asignados al barbero).

#### Alta por el barbero

- `GET /api/barbero/reservas/clientes?q=...` busca por coincidencia parcial de nombre o correo electrónico (2–254 caracteres), sin distinguir mayúsculas.
  Devuelve hasta diez clientes activos con `id` de usuario, `nombre`, `email` y el indicador `hayMas`.
- `GET /api/barbero/reservas/opciones?cliente=ID_USUARIO&servicio=ID_SERVICIO` devuelve el cliente,
  los servicios activos asignados y los días/horarios disponibles para ambos. `servicio` es opcional.
- `POST /api/barbero/reservas` recibe `{ cliente, servicio, fecha, hora, precio_referencia, duracion_minutos }`.
  Solo la sesión determina el barbero. El alta comparte las validaciones y bloqueos de la reserva del cliente;
  devuelve `201 { id }` o `409` si las condiciones cambiaron. `creado_por` identifica al barbero.
- Si el cliente no tiene cuenta, el barbero pide al administrador que la cree antes de reservar.

#### Reprogramación por el barbero

- `GET /api/barbero/reservas/:id/opciones-reprogramacion`: devuelve
  `{ reserva, dias, hoy, zonaHoraria }`; `reserva` incluye el turno actual y
  su `revision`. Solo reservas propias, confirmadas y antes de su inicio.
- `POST /api/barbero/reservas/:id/reprogramar`: acepta exclusivamente
  `{ fecha: "AAAA-MM-DD", hora: "HH:MM", revision: "..." }`.
- Mantiene ID, cliente, barbero, servicio, precio y duración reservados;
  únicamente actualiza `inicio` y `fin`.
- No aplica el mínimo de dos horas del cliente. El inicio original y el nuevo
  deben seguir siendo futuros al ejecutar el UPDATE, tras esperar bloqueos.
- Disponibilidad: hoy + seis días calendario, inicios cada 15
  minutos, jornada completa, sin superposición del barbero ni del cliente.
  La propia reserva se excluye; las franjas usan `[inicio, fin)`.
- Si el servicio fue desactivado o desasignado, rechaza tanto la consulta como
  el guardado y conserva el turno original.
- Transacción READ COMMITTED: cuenta → cliente → reserva → barbero → servicio;
  revisión optimista y disponibilidad revalidadas con los bloqueos adquiridos.
- `200`: `{ id, fecha, mensaje }`; `400` por datos inválidos/campos extra,
  `404` por recurso ajeno/inválido, `409` por turno iniciado, estado/revisión
  modificados, servicio no habilitado o franja ocupada.
- Tras guardar, el frontend redirige a la agenda de la **nueva fecha** y conserva
  Día/Semana. El límite de dos horas y el flujo del cliente no cambian.

#### Cancelación por el barbero

- `POST /api/barbero/reservas/:id/cancelar`: acepta exclusivamente
  `{ motivo_cancelacion?: "..." , revision: "..." }`.
- Solo reservas propias, `confirmada` y antes de su hora de inicio. No aplica el
  mínimo de dos horas del cliente ni cambia el flujo de cancelación del cliente.
- El motivo es opcional: se recortan los espacios de los extremos y admite hasta
  500 caracteres. Si queda vacío se guarda `"Cancelada por el barbero."` para
  conservar la auditoría junto con `cancelado_por`.
- Transacción READ COMMITTED: cuenta → cliente → reserva → barbero. La revisión y
  el inicio se revalidan después de los bloqueos y en la actualización SQL.
  Se permite cancelar aunque la ficha o el servicio estén inactivos.
- Libera el horario, conserva la reserva en el historial y no elimina datos.
  Un segundo envío no reemplaza el motivo ni el actor ya registrados.
- `200`: `{ id, mensaje }`; `400` por datos inválidos/campos extra, `403` cuenta
  no habilitada, `404` reserva ajena/inexistente, `409` turno iniciado,
  estado/revisión modificados.
- El modal muestra cliente, servicio, fecha y horario; el motivo es opcional. Al
  confirmar se vuelve a la agenda con fecha/vista originales y un aviso de éxito.

#### Ausencia por el barbero

- `POST /api/barbero/reservas/:id/ausencia`: acepta exclusivamente
  `{ revision: "..." }`.
- Solo reservas propias y `confirmada`, desde 10 minutos después de su hora de
  inicio (reloj del servidor). No tiene tope superior mientras siga confirmada.
- Transacción READ COMMITTED: cuenta → cliente → reserva → barbero. La revisión y
  la tolerancia se revalidan después de los bloqueos y en la actualización SQL.
  Se permite marcar la ausencia aunque la ficha o el servicio estén inactivos.
- Marca la reserva como `ausente`, un estado terminal. La franja **no** se libera:
  solo `cancelada` deja disponible el horario.
- `200`: `{ id, mensaje }`; `400` por datos inválidos/campos extra, `403` cuenta no
  habilitada, `404` reserva ajena/inexistente, `409` tolerancia no cumplida o
  estado/revisión modificados.
- El modal muestra cliente, servicio, fecha y horario. Al confirmar se vuelve a la
  agenda con fecha/vista originales y un aviso de éxito.

`POST /api/barbero/reservas/:id/atencion` requiere sesión de barbero:

```json
{
  "servicio": "UUID del servicio realizado",
  "importe": "12000.50",
  "medio_pago": "efectivo",
  "observacion": "Motivo si cambia servicio o importe",
  "revision": "Revisión recibida al abrir el detalle"
}
```

- Reserva propia y confirmada, desde su inicio (reloj del servidor). Nunca cambia
  servicio, horario ni precio originales de la reserva.
- Importe ARS entre 0 y 9999999999,99, hasta dos decimales; admite coma o punto
  decimal y se persiste como `numeric(12,2)`. No hay procesamiento de pagos.
- `medio_pago`: `efectivo`, `transferencia` o `tarjeta`.
- Si cambia servicio o importe frente a la reserva, exige `observacion`
  de 1–500 caracteres sin espacios extremos. Si no cambia nada, guarda NULL.
- Conserva el servicio y precio reservados aunque el servicio haya sido
  desactivado/desasignado; las alternativas deben seguir activas y asignadas.
- En una transacción bloquea cuenta → cliente → reserva → barbero → servicio,
  registra atención y cobro y marca la reserva atendida. Restricciones únicas
  evitan atención/cobro duplicados; un fallo revierte las tres escrituras.
- Devuelve `201` con `{ id, mensaje }`; `400` por datos inválidos, `404` por
  recurso ajeno/inexistente, `409` si cambió la revisión, estado o habilitación,
  o si el turno aún no comenzó. El frontend vuelve con `303` a la agenda.

#### Atención sin reserva

- `GET /api/barbero/atenciones/opciones`: servicios activos asignados, límites
  `fecha_minima` y `hoy`, y `aviso` con `revision` y horarios.
- `POST /api/barbero/atenciones`: recibe `solicitud` (UUID por envío), `cliente`
  (`{ tipo: "registrado", id }` de usuario o `{ tipo: "ocasional", nombre, telefono }`),
  `momento` (`{ tipo: "ahora" }` o `{ tipo: "anterior", fecha, hora }`), `servicio`,
  `importe`, `medio_pago` y, si se confirmó el aviso, `revision_aviso`.
- Las cargas anteriores admiten hoy y los seis días previos, sin horas futuras.
  Para `ahora`, una revisión de aviso faltante o desactualizada devuelve `409` con
  `aviso` actualizado. Solo cuentan las reservas confirmadas propias en curso
  o que empiezan en los próximos 30 minutos.
- `201 { id, mensaje }` al guardar; `200` para un reintento del mismo envío.
  La ficha ocasional, la atención sin reserva y el cobro se guardan en una sola
  transacción. `fecha_atencion` indica cuándo se atendió y `cobros.fecha` cuándo se cargó.

#### Historial de atenciones del barbero

- `GET /api/barbero/historial`: `{ atenciones, paginacion }`, 10 por página.
  Acepta `desde`/`hasta` (fechas inclusivas), `cliente` (nombre
  parcial), `origen` (`con_reserva` u `ocasional`) y `pagina`.
- `GET /api/barbero/historial/:id`: `{ atencion }`, con el horario del turno si
  existe. Devuelve `404` para IDs inválidos, ajenos o inexistentes.
- `GET /api/barbero/historial/exportar`: `.xlsx` con todas las filas filtradas,
  sin `pagina`. Comparte el orden descendente por fecha de atención e ID.
- Las tres rutas requieren sesión de barbero y consultan sus atenciones
  registradas, con o sin reserva.

#### Historial de atenciones en administración

- `GET /api/barberos/opciones-historial`: lista de `{ id, nombre, activo }`,
  incluidos los barberos inactivos. La agenda mantiene su propio selector de activos.
- `GET /api/barberos/:barberoId/historial`, `.../historial/:id` y
  `.../historial/exportar`: requieren sesión de administrador. Usan los mismos
  filtros, orden y paginación que el historial personal, para un solo barbero.
  El detalle devuelve `404` si la atención no le pertenece.
- La exportación identifica al barbero en el nombre del archivo y en una columna.
  Incluye todas las coincidencias; sin resultados conserva solo los encabezados.

### Administración de usuarios

Todas las rutas requieren sesión de administrador y devuelven `Cache-Control: no-store`.

| Método | Ruta | Resultado |
| --- | --- | --- |
| `GET` | `/api/usuarios` | `{ usuarios, paginacion }`: listado filtrado, 10 usuarios por página |
| `POST` | `/api/usuarios` | `201`: crea cuenta y perfil en una transacción |
| `POST` | `/api/usuarios/:id/editar` | Actualiza email y datos del perfil |
| `POST` | `/api/usuarios/:id/clave` | Establece una nueva contraseña |
| `POST` | `/api/usuarios/:id/estado` | Habilita o deshabilita sin eliminar registros |

El listado acepta estos parámetros de consulta opcionales:

| Parámetro | Valores / comportamiento |
| --- | --- |
| `busqueda` | Coincidencia parcial literal en nombre o email, sin distinguir mayúsculas; máximo 254 caracteres |
| `rol` | `cliente`, `barbero`, `administrador` o vacío para todos |
| `estado` | `habilitado`, `deshabilitado` o vacío para todos; usa el estado efectivo de cuenta y perfil |
| `pagina` | Entero positivo, por defecto `1`; si excede el total, devuelve la última página disponible |

Ejemplo: `/api/usuarios?busqueda=ana&rol=cliente&estado=habilitado&pagina=2`.
Cada usuario incluye `id`, `email`, `rol`, `nombre`, `telefono` y `activo`.
La respuesta incluye `paginacion: { pagina, porPagina: 10, total, totalPaginas }`.
Sin resultados devuelve `usuarios: []`, `total: 0`, `pagina: 1` y `totalPaginas: 1`.
Los parámetros inválidos responden `400`. Total y filas se consultan en una misma
instantánea, ordenados por creación descendente e ID para una paginación estable.

- Alta: `email`, `password`, `rol` (`cliente`, `barbero` o `administrador`).
  Clientes requieren además `nombre` y `telefono`; barberos, `nombre`.
- Edición: `email` y los mismos campos de perfil. El rol es fijo y no se admite
  en la edición. Los administradores se identifican por email.
- Contraseña: `{ "password": "UnaNuevaClave!2026" }`, con las reglas del registro.
- Estado: `{ "activo": false }` o `{ "activo": true }`. En barberos se actualizan
  juntos `usuarios.activo` y `barberos.activo`.
- No se permite deshabilitar la cuenta propia. Las cuentas deshabilitadas conservan
  su email reservado y dejan de acceder en la siguiente solicitud autenticada.
- No existe operación de eliminación. Los cambios responden `{ mensaje }`.
- Errores adicionales: `404` usuario inexistente y `403` autodeshabilitación.

La pantalla `/admin/usuarios` ofrece altas, edición, contraseña y estado mediante
modales. El menú compartido de administración está debajo del título y del botón
de tema, con accesos a Panel, Usuarios, Servicios, Barberos y Mi cuenta. Los filtros se aplican con
Filtrar o Enter; Limpiar restablece el listado. Filtros y página se guardan en la URL,
se conservan tras modificar usuarios y se vuelve a la primera página al filtrar.
La tabla mantiene columnas en móvil con desplazamiento horizontal. Las acciones
usan iconos con nombres accesibles; la paginación muestra rango, total y Anterior/Siguiente.

### Administración de servicios

Aplicar `npm run db:migrate` para crear `servicios` mediante `002_servicios.sql`.
La migración es repetible y no precarga servicios. No se requieren dependencias nuevas.

Todas las rutas requieren sesión de administrador y responden `Cache-Control: no-store`.

| Método | Ruta | Resultado |
| --- | --- | --- |
| `GET` | `/api/servicios` | `{ servicios, paginacion }`, 10 filas por página |
| `POST` | `/api/servicios` | `201`: crea un servicio activo |
| `POST` | `/api/servicios/:id/editar` | Actualiza nombre, precio y duración sin cambiar su estado |
| `POST` | `/api/servicios/:id/estado` | Desactiva o reactiva; nunca elimina el registro |

Alta y edición:

```json
{
  "nombre": "Corte clásico",
  "precio_referencia": "8500.50",
  "duracion_minutos": 20
}
```

- Nombre obligatorio de 2 a 120 caracteres, sin espacios en los extremos y único sin
  distinguir mayúsculas. Un servicio inactivo también reserva su nombre.
- Precio en ARS, desde cero y hasta `9999999999.99`, con hasta dos decimales. Se persiste
  como `numeric(12,2)` y la API lo devuelve como **string decimal** para mantener exactitud.
  La entrada admite string (punto o coma decimal, sin separadores de miles) o número JSON.
  Es un precio de referencia, no el importe obligatorio del cobro.
- Duración: minutos enteros positivos, hasta el límite de `integer` de PostgreSQL;
  admite número o string entero. No necesita ser múltiplo de 15.
- Estado: `{ "activo": false }` desactiva; `{ "activo": true }` reactiva.
- Cada fila incluye `id`, `nombre`, `precio_referencia`, `duracion_minutos` y `activo`.
- Filtros GET: `busqueda` (parcial literal por nombre, máximo 120 caracteres),
  `estado` (`activo`, `inactivo` o vacío) y `pagina` (entero positivo; por defecto 1).
- Orden alfabético sin distinguir mayúsculas, con ID como desempate. El total y las
  filas usan la misma instantánea SQL. `paginacion` tiene `pagina`, `porPagina: 10`,
  `total`, `totalPaginas`; sin resultados devuelve página 1 de 1. Una página que excede
  el total se ajusta a la última disponible.
- Errores: `400` datos inválidos, `401` sin sesión, `403` rol no autorizado,
  `404` servicio inexistente, `409` nombre duplicado. No existe operación DELETE.

`/admin/servicios` reutiliza el menú y los modales existentes. Crear, editar y cambiar
estado se realizan en modales con validación y confirmación. La tabla muestra precios
con formato argentino, duración en minutos, estado e iconos accesibles. Conserva columnas
en móvil con desplazamiento horizontal. Filtrar/Enter, Limpiar y Anterior/Siguiente
mantienen su estado en la URL; modificar un servicio conserva filtros y ajusta páginas vacías.
La asignación de barberos y las reservas quedan fuera de este módulo.

### Configuración de barberos

`npm run db:migrate` aplica `003_configuracion_barberos.sql`: relaciones
`barbero_servicios` y bloques de `horarios_laborales`. No copia horarios generales
ni asigna servicios a los barberos existentes o nuevos. No requiere dependencias nuevas.

Todas las operaciones requieren sesión de administrador y responden `Cache-Control: no-store`.
El identificador de las rutas es **`barberos.id`**, no `usuarios.id`.

| Método | Ruta | Resultado |
| --- | --- | --- |
| `GET` | `/api/barberos` | `{ barberos, paginacion }`, 10 filas por página |
| `GET` | `/api/barberos/:id` | `{ barbero, servicios, horarios }`: ficha y opciones de configuración |
| `POST` | `/api/barberos/:id/servicios` | Reemplaza la selección de servicios del barbero |
| `POST` | `/api/barberos/:id/jornada` | Reemplaza los tramos de un solo día de la semana |

- El listado acepta `busqueda` (nombre/email parcial literal, máximo 254 caracteres),
  `estado` (`activo`, `inactivo` o vacío) y `pagina` (entero positivo, por defecto 1).
  Ordena por nombre e ID; ajusta páginas fuera del total y devuelve página 1 de 1 si está vacío.
- Cada barbero incluye `id`, `usuario_id`, `nombre`, `email` y `activo` efectivo:
  cuenta y ficha deben estar activas. El listado añade `servicios_habilitados`
  (servicios activos asignados) y `dias_laborales` (días con al menos un tramo).
- El detalle devuelve los servicios activos del catálogo y los inactivos ya asignados.
  Cada opción incluye `id`, `nombre`, `activo` y `asignado`.
- La selección se envía como `{ "servicios": ["uuid-del-servicio"] }`. Se puede vaciar
  con `{ "servicios": [] }`. Rechaza IDs repetidos, inexistentes o nuevos servicios inactivos.
  Los ya asignados que se desactiven pueden conservarse o quitarse. Si se conservan,
  recuperan la habilitación al reactivarse en el catálogo.
- Los horarios corresponden a la semana habitual, en hora local de la barbería;
  `dia_semana` es un número de 1 (lunes) a 6 (sábado). Las horas son strings `HH:mm`,
  de 08:00 a 20:00, con precisión al minuto y fin posterior al inicio.
  No se permiten tramos superpuestos ni duplicados, pero sí tramos contiguos.

Ejemplo de jornada con dos tramos:

```json
{
  "dia_semana": 1,
  "bloques": [
    { "hora_inicio": "08:10", "hora_fin": "12:30" },
    { "hora_inicio": "15:00", "hora_fin": "19:45" }
  ]
}
```

`{ "dia_semana": 2, "bloques": [] }` deja el martes **Sin jornada**, sin modificar
los demás días. Un día no configurado no aplica automáticamente 08:00–20:00.
El detalle devuelve cada tramo con `id`, `dia_semana`, `hora_inicio` y `hora_fin`.

Los guardados reemplazan la selección o el día completo en una transacción,
serializados mediante bloqueo de la fila del barbero. Las horas se validan antes
de reemplazar; cualquier error conserva la configuración anterior. La selección
bloquea los servicios consultados mientras valida su estado. Dos guardados del mismo
día no mezclan bloques: prevalece el último; guardados de distintos días se conservan.
Las escrituras directas SQL deben respetar también la validación de superposición
y la serialización usadas por este módulo.

Errores: `400` datos inválidos (incluye errores por tramo en `campos`), `401` sin sesión,
`403` rol incorrecto, `404` barbero inexistente, `409` selección de servicios no disponible.
No se crean ni eliminan cuentas desde este módulo. La gestión de cuentas permanece
en Usuarios; deshabilitar un barbero conserva sus asignaciones y su semana laboral.

El menú abre `/admin/barberos`, con tabla móvil desplazable, filtros en URL y acceso
por icono a `/admin/barberos/:id`. La ficha conserva el enlace al listado filtrado.
Los servicios se eligen en un modal y cada día se edita en su propio modal con
Añadir/Quitar tramo. Cerrar sin guardar no modifica nada. Se mantienen temas y navegación
por teclado. Los bloqueos por fecha son un módulo futuro; las reservas se describen
a continuación. Cambiar una jornada o habilitación no modifica reservas existentes.

### Reservas del cliente

Requiere sesión de **cliente** y responde `Cache-Control: no-store`.

| Método | Ruta | Resultado |
| --- | --- | --- |
| `GET` | `/api/reservas/opciones` | `{ servicios, barberos, dias, zonaHoraria, hoy }` para el recorrido |
| `POST` | `/api/reservas` | `201`: guarda un turno confirmado y devuelve `{ id }` |
| `GET` | `/api/reservas` | `{ reservas, paginacion }`: historial propio, 10 por página |
| `GET` | `/api/reservas/:id` | `{ reserva }`: comprobante exclusivo del cliente propietario |
| `GET` | `/api/reservas/:id/opciones` | Opciones de reprogramación, reserva actual con `revision` y selección válida |
| `POST` | `/api/reservas/:id/reprogramar` | `200 { id }`: actualiza la misma reserva, sin crear otra |
| `POST` | `/api/reservas/:id/cancelar` | `200 { id, mensaje }`: cancela con motivo obligatorio y conserva el historial |

Aplicar `npm run db:migrate` para crear `reservas` con `004_reservas.sql`.
La migración `005_cancelacion_reservas.sql` agrega `motivo_cancelacion` y `cancelado_por`
(referencia a `usuarios`). Conserva las reservas anteriores sin inventar motivos ni actores.
No requiere extensiones de PostgreSQL ni dependencias nuevas.

- Parámetros opcionales `servicio` y `barbero` (UUID); barbero requiere servicio.
- Sin selección devuelve todos los servicios activos, con nombre, duración y precio de referencia
  (string decimal). Con servicio devuelve solo barberos con cuenta/ficha activas y habilitados.
  No expone emails, teléfonos, identificadores de cuenta ni configuración administrativa.
- Con barbero devuelve hasta seis fechas dentro de la ventana de hoy más seis días
  calendario, en `America/Argentina/Buenos_Aires`, con `horas: [{ inicio, fin }]`
  en formato `HH:mm`. Los domingos no se incluyen. El día de hoy se omite si no
  tiene horarios disponibles; el resto de los días hábiles se conserva.
  `hoy` identifica la fecha local de referencia para etiquetar correctamente el día.
- Los inicios son múltiplos de 15 minutos, estrictamente futuros; la duración completa debe
  caber en un tramo laboral real, de lunes a sábado entre 08:00 y 20:00.
  Los días sin jornada o sin intervalos válidos incluyen `horas: []`.
- Se descuentan los intervalos ocupados tanto del barbero como del cliente autenticado,
  aunque este último haya reservado con otro barbero. No se exponen los turnos ajenos.
  Los intervalos son `[inicio, fin)`: se permite comenzar justo cuando termina otro.
- Catálogo, asignaciones, jornadas y ocupaciones se consultan en una misma instantánea.
- Errores: `400` selección inválida, `401` sin sesión, `403` rol incorrecto,
  `409` servicio desactivado o barbero no habilitado.

Historial (`GET /api/reservas`):

- Parámetro opcional `pagina`: entero positivo, por defecto 1. El total y las filas se
  consultan en una misma instantánea de solo lectura; una página fuera de rango se ajusta
  a la última disponible. El cliente solo ve sus propias reservas.
- Orden: primero las reservas `confirmada` cuyo `fin` todavía no pasó, por inicio ascendente;
  después el resto (pasadas, atendidas, ausentes y canceladas), por inicio descendente.
- Cada fila replica los campos del comprobante: `id`, `estado`, `servicio`, `barbero`,
  `cliente`, `fecha`, `hora_inicio`, `hora_fin`, `duracion_minutos`, `precio_referencia`
  y `motivo_cancelacion`. `puede_reprogramar` y `puede_cancelar` los calcula el servidor.
- Errores: `400` página inválida, `401` sin sesión, `403` rol incorrecto.

La portada y `/cliente` enlazan a `/cliente/reservar`. El recorrido usa los pasos
servicio → barbero → fecha/hora → revisión → resultado; conserva la selección en la URL
y borra las dependencias al cambiar una elección. El login conserva el destino de pantalla,
sin el sufijo interno `.data` de React Router.

El panel del cliente tiene un menú con Panel, Historial y Mi cuenta. `/cliente/historial`
muestra una tabla con fecha, hora, estado y **Ver detalle**; el detalle vive en
`/cliente/historial/:id` y conserva la página de origen. **Reprogramar** abre el recorrido
existente en modo edición (`/cliente/reservar?reprogramar=ID&pagina=N`), precargado con
los datos actuales. **Cancelar reserva** abre un diálogo de confirmación con motivo obligatorio.
`/cuenta` reutiliza el menú para el rol cliente. El recorrido de reserva conserva su barra
de progreso y no muestra este menú.

Confirmación (`POST /api/reservas`):

```json
{
  "servicio": "UUID-del-servicio",
  "barbero": "UUID-del-barbero",
  "fecha": "2026-11-25",
  "hora": "09:15",
  "precio_referencia": "15000.00",
  "duracion_minutos": 30
}
```

- Cliente y usuario creador salen de la sesión, nunca del formulario. Precio y fin se
  calculan con el servicio vigente; los valores enviados solo detectan cambios desde la revisión.
  Si precio o duración cambiaron, devuelve `409` y exige revisar los valores actualizados.
- Una transacción READ COMMITTED bloquea cuentas antes de perfiles (como Usuarios), luego
  la fila del cliente, la del barbero y el servicio. Revalida estados, habilitación,
  jornada, ventana, futuro y disponibilidad completa después de adquirir los bloqueos.
  Así, solicitudes simultáneas con un mismo cliente o barbero se serializan.
- Cualquier futuro escritor de reservas, cancelaciones, reprogramaciones o bloqueos debe
  respetar el mismo protocolo de bloqueos. Las escrituras SQL directas no están protegidas
  contra solapamientos por una restricción de exclusión.
- Se guardan inicio/fin `timestamptz`, precio de referencia original `numeric(12,2)`,
  relaciones, estado y auditoría de creación. No hay eliminación desde la API.
  Solo `cancelada` libera la franja; `ausente` y `atendida` la conservan.
- Errores: `400` cuerpo inválido, `401` sin sesión, `403` rol/cuenta no habilitados,
  `409` datos cambiados u horario no disponible. Un comprobante ajeno o inexistente
  devuelve el mismo `404`; uno propio sigue accesible si se desactiva el servicio/barbero.
- El comprobante contiene ID, estado, servicio, barbero, cliente, fecha local, horas,
  duración y precio de referencia guardados (string decimal), `puede_reprogramar`,
  `puede_cancelar`, `motivo_cancelacion` y una `revision` de sus datos actuales.
  Los nombres se consultan de las fichas; el actor de cancelación se guarda pero no se expone.

«Confirmar reserva» envía un POST y redirige al comprobante por ID; recargarlo no vuelve
a reservar ni valida el turno contra los horarios libres. Ante conflictos conserva la
selección posible y actualiza las opciones. Antes de confirmar no se aparta ningún horario.

Reprogramación:

- Solo el propietario puede modificar una reserva `confirmada` si faltan **al menos dos horas
  para su inicio actual** (RN-08). El servidor verifica el límite al consultar opciones y
  nuevamente al confirmar, después de esperar los bloqueos. El detalle explica el límite
  cuando ya no se permite. No se implementa la excepción administrativa.
- Puede cambiar servicio, barbero, fecha y hora, dentro de la misma ventana de disponibilidad.
  Servicio y barbero deben estar activos y habilitados. Se excluye únicamente esta reserva
  del cálculo de ocupaciones del cliente y del barbero.
- `GET /:id/opciones` acepta los mismos parámetros opcionales de selección. Por defecto usa
  el servicio/barbero actuales; si dejan de estar disponibles, limpia la selección inválida.
  Devuelve el catálogo y días, más `reserva` (datos actuales, IDs de servicio/barbero y
  `revision`) y `seleccion: { servicio, barbero }`.
- Mantener el servicio conserva precio y duración guardados, incluso si cambió el catálogo.
  Cambiarlo usa los valores vigentes del servicio nuevo. Los valores de la revisión se
  verifican otra vez al guardar; si cambiaron, exige revisarlos.
- `POST /:id/reprogramar` recibe los mismos campos del alta más `revision`, devuelta por
  las opciones. Esta revisión se calcula a partir de los datos guardados, sin columna nueva;
  evita sobrescribir cambios de otra pestaña o repetir un envío desactualizado.
- Comparte el protocolo transaccional del alta: cuenta → cliente → reserva propia →
  cuenta del barbero → barbero → servicio. Actualiza las relaciones, inicio/fin y precio,
  manteniendo ID, estado confirmado y auditoría de creación. Libera la franja anterior
  únicamente al confirmar; ante cualquier error conserva la reserva original.
- La revisión visual compara turno actual y nuevo; confirmar redirige al detalle con aviso
  de éxito y conserva la página del historial. Salir sin confirmar no modifica nada.
- Errores: `400` cuerpo/selección inválidos, `401` sin sesión, `403` rol/cuenta no habilitados,
  `404` uniforme para reserva ajena o inexistente, `409` plazo/estado no permitidos,
  revisión desactualizada, servicio/barbero no disponibles o franja ocupada.

Cancelación (`POST /api/reservas/:id/cancelar`):

```json
{
  "motivo_cancelacion": "No puedo asistir por un imprevisto.",
  "revision": "Valor recibido en el detalle de la reserva"
}
```

- Solo el propietario puede cancelar una reserva `confirmada` con **al menos dos horas
  de anticipación al inicio actual**. El estado cancelado es terminal.
- El motivo es obligatorio: se recortan los espacios de los extremos, no se acepta solo
  espacio en blanco y el máximo es 500 caracteres. El actor se obtiene de la sesión,
  nunca del formulario. Ambos datos se guardan en la misma transacción.
- Bloqueos en orden cuenta del cliente → cliente → reserva → barbero. La revisión debe
  coincidir con el turno que el cliente vio; el plazo se revalida después de esperar los
  bloqueos y en la actualización SQL. No se exige que servicio/barbero sigan activos.
- Solo cambia estado, motivo y actor; conserva ID, horario, precio, relaciones y auditoría
  de creación. Libera la franja del cliente y del barbero sin eliminar la reserva del historial.
  Un doble envío no reemplaza el motivo ni al actor ya registrados.
- El diálogo muestra servicio, barbero, fecha y horario; ofrece **Conservar mi turno** y
  **Confirmar cancelación**. Cerrar o presionar Escape no modifica nada. Durante el envío
  no se permite confirmar otra vez ni cerrar. La confirmación mantiene la página del historial.
- Si la reserva cambió desde otra pestaña, se cierra el diálogo, se informa el conflicto y
  se recarga el detalle. Es necesario abrir otra confirmación sobre los datos actualizados.
- El detalle del turno cancelado muestra el motivo; las cancelaciones anteriores sin ese
  dato muestran «No registrado.». El servidor usa `NULL` para esos datos históricos.
- Errores: `400` cuerpo/motivo/revisión inválidos, `401` sin sesión, `403` rol/cuenta no
  habilitados, `404` uniforme para reserva ajena o inexistente, `409` plazo/estado no
  permitidos o reserva modificada. Cualquier fallo conserva el turno original.

**Fuera de alcance:** correos (sin envío ni programación), bloqueos manuales,
excepción administrativa al plazo y reservas creadas por barberos/administradores.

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
├── modules/usuarios/        # administración de cuentas y perfiles, sin eliminación
├── modules/servicios/       # catálogo, precios de referencia, duración y estado
├── modules/barberos/        # servicios habilitados y jornadas habituales por día
├── modules/reservas/        # opciones de reserva para clientes, solo lectura y sin confirmación
├── routes/index.ts          # router raíz montado en /api
└── utils/app-error.ts       # error de aplicación con statusCode
```

Cada módulo nuevo vive en `src/modules/<dominio>/` con `*.routes.ts`, `*.controller.ts` y `*.service.ts`, y se registra en `src/routes/index.ts`.
