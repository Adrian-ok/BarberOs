# MEMORY.md — BarberOs
## Estado actual
- React Router 8 SSR + Vite + Tailwind; Express 5 + TypeScript + `pg`: auth, administración y reservas.
- Base local `barber_os`: migraciones 001–006 aplicadas; atenciones y cobros con trazabilidad y restricciones únicas.
- `db:migrate` transaccional y repetible; `db:seed` crea cuentas de `.env` sin modificar existentes.
- Usuarios/servicios: gestión en modales y filtros; Barberos: ficha, servicios habilitados y jornada por día.
- Menú barbero: Panel, Agenda y Mi cuenta; logout solo en Mi cuenta.
- Reservas: alta/reprogramación/cancelación transaccionales, comprobante, historial y detalle; sin correo. Barbero: «Ver reserva» incluye teléfono/correo del cliente como enlaces tel:/mailto: debajo del nombre; solo detalle propio, sin exponerlos en la agenda.
## Decisiones (y por qué)
- Alta desde Agenda: búsqueda por nombre o correo de clientes activos; sin cuenta, el barbero pide el alta al administrador. El turno pertenece al cliente y `creado_por` al barbero de sesión; sin migraciones.
- Registro público solo cliente; luego login con email precargado, sin sesión automática.
- JWT HS256 en cookie HttpOnly `barberos_sesion`, SameSite=Lax; Secure/HTTPS en producción; 1 o 7 días.
- Contraseña: mínimo 8 caracteres, mayúscula y símbolo; máximo 72 bytes UTF-8 (bcrypt, 10 rondas).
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
- Disponibilidad descuenta solapes del barbero Y cliente; `[inicio, fin)` permite turnos consecutivos.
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
## Verificación y errores a evitar
- Alta barbero: tipos/build, navegador (búsqueda vacía y confirmación en agenda semanal), titular/actor e historial. Dos sesiones: 201/409; un turno con otro barbero impide reservar al mismo cliente. Datos de prueba retirados.
- Reprogramar barbero: tipos/build; 43 consultas API + carrera y cruce de inicio durante UPDATE; cliente ≥2h intacto. Navegador: modal, cambio de día, 320px, servicio desactivado antes/después de abrir, conflicto conserva selección y turno. Atención/cobro: 38 consultas y rollback simulado previos.
- Cancelar barbero: typecheck/build; navegador en 320px y escritorio. Probados motivo vacío y escrito, aviso en agenda, turno liberado, motivo/actor en base, turno iniciado deshabilitado y conflicto de revisión con «Cerrar y revisar reserva». Reserva usada restaurada a confirmada.
- Ausencia: tipos/build y 16 comprobaciones API (permisos, tolerancia, revisión, duplicados/carrera, persistencia y sin tope). Navegador: modal a 320px, aviso/franja ocupada, conflicto en dos pestañas y revisar estado. Reserva y horario originales restaurados; servidores cerrados.
- Contacto: tipos/build y API con credenciales existentes; campos coinciden con ficha/cuenta, acceso restringido; navegador: enlaces y orden correctos, sin desborde a 320px. Sin modificar datos. Pruebas previas retiradas; servidores cerrados.
- Futuros escritores deben respetar bloqueos: no hay exclusión SQL de solapes. API en `backend/README.md`.
- Escapar %, _ y barra inversa en búsqueda ILIKE; contar y paginar en la misma instantánea SQL.
- Validar redirectTo normalizado; al requerir sesión quitar `.data` y `_routes` internos para volver a la pantalla.
## Pendiente
- Pendientes: excepción admin al plazo, bloqueos, reservas por admin, atención sin turno, corrección de cobros e ingresos; sin correo.
- Sin recuperación/verificación de email, cambio de clave autogestionado ni refresh token; un JWT sobrevive a logout hasta expirar o desactivar la cuenta.
