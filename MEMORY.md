# MEMORY.md — BarberOs
## Estado actual
- React Router 8 SSR + Vite + Tailwind; Express 5 + TypeScript + `pg`: auth, administración y reservas.
- Base local `barber_os`: migraciones 001–008 aplicadas; `bloqueos_agenda` conserva el período original y cuándo se levantó.
- `/admin/agenda`: hoy/día, un barbero activo por vez, sin selección inicial. «Hoy» redirige a la ruta pública, nunca al `pathname` interno `.data`; verificado en Día y Semana conservando el barbero. Detalle y cuatro acciones compartidos con el barbero, con el administrador como actor.
- Usuarios/servicios: gestión en modales y filtros; Barberos: ficha, servicios y jornada por día. Menú barbero: Panel, Agenda, Historial y Mi cuenta; logout en Mi cuenta.
- Reservas: alta/reprogramación/cancelación transaccionales, comprobante, historial y detalle; sin correo. Barbero: «Ver reserva» incluye teléfono/correo del cliente como enlaces tel:/mailto: debajo del nombre; solo detalle propio, sin exponerlos en la agenda.
## Decisiones (y por qué)
- Alta y atención sin turno desde ambas agendas: la personal usa el barbero de sesión; la administrativa fija el barbero activo de la ruta y registra al administrador como autor. Reserva solo para cliente activo («Ir a Usuarios» si no aparece); atención también admite ocasional. Reintentos de atención con igual actor/solicitud pero distinto barbero: 409.
- Registro público solo cliente; luego login con email precargado, sin sesión automática.
- JWT HS256 en cookie HttpOnly `barberos_sesion`, SameSite=Lax; Secure/HTTPS en producción; 1 o 7 días.
- Contraseña: mínimo 8 caracteres, mayúscula y símbolo; máximo 72 bytes UTF-8 (bcrypt, 10 rondas). `Campo` centraliza el botón mostrar/ocultar: inicia oculto y conserva el valor. Verificado en login, registro, alta y cambio de clave administrativos.
- Backend consulta rol/estado actuales; ficha de barbero inactiva también bloquea acceso.
- Loaders/actions reenvían Cookie/Set-Cookie; `VITE_API_URL` default `http://localhost:3000`. JWT nunca en localStorage.
- Paneles `/cliente|barbero|admin`, `/cuenta` común; sin sesión → login, rol incorrecto → su panel.
- `/barbero/agenda` y GET API: consulta propia, día/semana en URL; lunes/Buenos Aires. `/barbero/reservas/:id`: detalle propio no cancelado; 404 uniforme ajeno/inválido. Solo confirmadas ofrecen acciones; cancelar antes del inicio y marcar ausencia desde inicio + 10 min.
- React Big Calendar + Luxon: excluye canceladas de grilla y contadores. «Sin reserva» sin acción dentro de jornada, «Fuera de jornada» fuera; ausente ocupa su franja.
- UI Inter, monocromo/azul, responsive, `lang="es"`; tema `.dark`/localStorage y script antiparpadeo.
- Sin eliminación/autodeshabilitación; estados de cuenta/barbero juntos; email reservado al desactivar.
- Paginación backend fija de 10; filtros con Filtrar/Enter y Limpiar, estado en URL, página ajustable.
- Servicios: nombre único incluso inactivo; precio ARS numeric(12,2)/API string; duración entera positiva, no múltiplo de 15.
- Barberos: rutas usan barberos.id, cuentas se gestionan en Usuarios; asignación inactiva se conserva.
- Jornadas: lunes=1 a sábado=6, 08:00–20:00 al minuto, sin solapes; vacío = Sin jornada; transacción por día/selección.
- Reserva: servicio → barbero → fecha/hora → revisión → resultado; selección en URL, dependencias se limpian.
- `/api/reservas`: opciones, alta, listado y detalle propios. Historial de 10: fecha/hora/estado/«Ver detalle»; confirmadas futuras asc, resto desc.
- Ventana hoy + 6, Buenos Aires, cada 15 min; intervalo dentro de un tramo real y futuro. Sin domingos ni hoy si está lleno; `hoy` etiqueta la fecha real.
- Disponibilidad compartida de alta/reprogramación descuenta turnos del cliente/barbero y bloqueos del barbero; `[inicio, fin)` permite turnos consecutivos.
- Alta READ COMMITTED: cuentas antes de perfiles; bloquea cliente → barbero → servicio y revalida.
- Precio original y fin se guardan; precio/duración cambiados desde revisión exigen confirmar valores nuevos.
- Comprobante por ID no consulta disponibilidad; recargar no duplica. Cancelar conserva historial y libera la franja.
- Reprogramar cliente: propietario/confirmada, ≥2 h; `/cliente/reservar?reprogramar=ID`, conserva ID/página. Permite servicio/barbero/fecha/hora; mismo servicio conserva precio/duración, otro usa catálogo.
- Reprogramar barbero: modal; GET `/:id/opciones-reprogramacion` y POST `/:id/reprogramar` bajo `/api/barbero/reservas`. Solo propia/confirmada y antes del inicio; fecha/hora sin tocar precio/duración/servicio. Bloquea servicio inactivo/desasignado, excluye propia reserva de solapes barbero/cliente; revisión y plazo revalidados tras bloqueos. Redirige a nueva fecha conservando vista.
- Cancelar: propietario/confirmada, ≥2 h; motivo obligatorio (trim, 1–500), actor de sesión. Diálogo con revisión optimista; conflicto exige revisar datos nuevos. Históricos sin motivo siguen NULL.
- Cancelar barbero: `POST /api/barbero/reservas/:id/cancelar`, propia/confirmada antes del inicio (sin mínimo de 2 h). Motivo opcional; vacío se guarda «Cancelada por el barbero.» para conservar actor. Revisión y bloqueos cuenta → cliente → reserva → barbero; vuelve a la agenda con aviso.
- Ausencia barbero: `POST /api/barbero/reservas/:id/ausencia` con revisión; propia/confirmada desde inicio + 10 min, sin tope superior. SQL revalida tolerancia tras bloqueos cuenta → cliente → reserva → barbero. Estado terminal, sin motivo ni migración; conserva franja y vuelve a agenda con aviso.
- Atención/cobro: modal desde detalle; POST `/api/barbero/reservas/:id/atencion`, propia/confirmada y desde inicio. Revisión congelada; cuenta → cliente → reserva → barbero → servicio; transacción única y antiduplícados.
- Servicio e importe precargados originales; cambiar servicio no cambia importe. ARS 0–9999999999,99 (coma/punto, dos decimales). Motivo trim 1–500 obligatorio si difiere servicio/importe, NULL si no. Original inactivo/desasignado permitido; alternativas activas/asignadas. Guarda servicio real, cobro, medio y actor, marca atendida sin alterar reserva original; vuelve a fecha/vista.
- Atención sin reserva desde Mi agenda: cliente con cuenta activa u ocasional (nombre y teléfono, sin cuenta). `POST /api/barbero/atenciones` guarda atención/cobro juntos e identifica cada envío. Ahora avisa por confirmadas propias en curso o próximas ≤30 min y revalida el aviso; anteriores admiten hoy + seis días previos en Buenos Aires, sin horas futuras. Fecha efectiva en atención, fecha de carga en cobro.
## Verificación y errores a evitar
- Bloqueos propios: vista previa revisada y cancelación atómica «Ausencia / cierre», nunca turnos iniciados. Ficha serializa altas; FOR UPDATE NOWAIT sobre reservas evita esperas cruzadas. Levantar solo libera el futuro. Verificados permisos, conflictos, límites, historial y agenda a 320px/escritorio.
- Reprogramar barbero: tipos/build; 43 consultas API + carrera y cruce de inicio durante UPDATE; cliente ≥2h intacto. Navegador: modal, cambio de día, 320px, servicio desactivado antes/después de abrir, conflicto conserva selección y turno. Atención/cobro: 38 consultas y rollback simulado previos.
- Agenda admin: verificados permisos, carrera de reserva con barbero, reintentos de cobro y autor en BD. Navegador: alta de reserva, consulta de Usuarios, atención registrada/ocasional, aviso de 30 min y retorno semanal a 320px. Datos de prueba retirados.
- Ausencia: tipos/build y 16 comprobaciones API (permisos, tolerancia, revisión, duplicados/carrera, persistencia y sin tope). Navegador: modal a 320px, aviso/franja ocupada, conflicto en dos pestañas y revisar estado. Reserva y horario originales restaurados; servidores cerrados.
- Contacto: tipos/build, API y navegador a 320px; permisos, enlaces y orden comprobados. Atención sin reserva: tipos/build, 35 solicitudes API (incluye reintentos simultáneos, reversión y cierre con reserva) y navegador a 320px para alta actual y anterior. Datos de prueba retirados.
- Historial personal y `/admin/historial` comparten filtros (fecha inclusiva Buenos Aires, cliente y origen), orden fecha/ID descendente y detalle de lectura. Admin elige un barbero, incluso inactivo; cambiarlo conserva filtros y reinicia página. Excel completo por selección; verificados 21 filas frente a 3 páginas, permisos, inactivo simulado y navegación a 320px.
- Panel del barbero: un turno propio en curso o próximo (aunque sea otro día); Hoy/Semana/Mes en Buenos Aires. Origen y cobros por fecha de atención, ausencias/cancelaciones por inicio previsto. Tipos/build, 13 solicitudes API, límites con reloj controlado y navegador a 320px/escritorio.
- `/admin` y `GET /api/barberos/panel`: ingresos por fecha efectiva y por barbero (incluye inactivos históricos); tarjeta sin canceladas, anillo con todos los estados; habilitados hoy según ficha y cuenta. Verificados permisos, sumas, límites, importe cero, 320px/escritorio, temas, período vacío y reintento.
- No hay exclusión SQL de solapes: respetar bloqueos. Escapar %, _ y barra inversa en ILIKE y contar/paginar en la misma instantánea. Validar redirectTo normalizado, sin `.data`/`_routes`. API en `backend/README.md`.
## Pendiente
- Administración: bloqueos de agendas ajenas y corrección de cobros. Pendientes correo, recuperación/verificación de email, cambio de clave autogestionado y refresh token.
