# SISTEMA WEB DE TURNOS PARA BARBERÍA

**Documento final de identificación del problema, análisis de requisitos y diseño del sistema**  
**Versión:** 2.0 | **Fecha:** 14/11/2026 | **Tipo:** Proyecto educativo  

*Base: entrevista de 20 preguntas, decisiones complementarias y validaciones posteriores. Se distinguen los acuerdos confirmados de los criterios técnicos propuestos para implementación.*

---

## 1. Identificación del problema

### 1.1 Situación actual
La barbería dispone de tres barberos y atiende por orden de llegada. El cliente elige al primer barbero disponible o espera a uno de su preferencia. Durante los períodos de alta demanda, algunos clientes se retiran sin recibir atención. Tras cada servicio, el barbero cobra y anota manualmente en un cuaderno el barbero, el servicio y el importe; a veces omite ese registro.

### 1.2 Problemas y efectos

| Código | Problema | Consecuencia |
| :--- | :--- | :--- |
| **P-01** | Sin reservas anticipadas ni agenda visible | Demoras, incertidumbre y pérdida de clientes. |
| **P-02** | Registro manual de servicios y cobros | Omisiones y errores en la información administrativa. |

### 1.3 Objetivos
* **General:** Implementar una aplicación web sencilla para organizar turnos y registrar de forma consistente las atenciones y cobros.
* Permitir reservas autogestionadas y reservas creadas por barberos.
* Calcular disponibilidad por servicio, barbero, jornada, reservas y bloqueos.
* Convivir con la atención sin turno.
* Registrar la atención y el cobro en una sola operación.
* Ofrecer historial e ingresos según permisos y enviar avisos por correo.

---

## 2. Alcance del proyecto

### 2.1 Incluido
* Cuentas de clientes con correo y contraseña; perfiles cliente, barbero y administrador.
* Servicios, precios de referencia, duraciones, barberos y asignaciones de servicios.
* Horarios semanales por barbero, múltiples bloques diarios y bloqueos por ausencia o feriados.
* Reservas, cancelaciones, reprogramaciones, inasistencias y clientes ocasionales.
* Atenciones con o sin reserva, cobros con medio de pago e importe real, correcciones trazables.
* Correos de confirmación, recordatorio, cancelación y reprogramación; consultas y reportes básicos.

### 2.2 Excluido expresamente
Pasarelas de pago, verificación bancaria, facturación electrónica y fiscal, múltiples sucursales, aplicaciones móviles nativas, cronómetros, inventario, nómina/comisiones, analítica avanzada y mensajería por WhatsApp/SMS. Registrar "tarjeta" o "transferencia" no implica procesar el pago.

---

## 3. Actores y permisos

| Actor | Operaciones principales |
| :--- | :--- |
| **Cliente** | Registrarse, iniciar sesión, reservar, consultar, cancelar y reprogramar sus propios turnos. |
| **Barbero** | Consultar solo su agenda, atenciones e ingresos; reservar para clientes, registrar ocasionales, atender sin turno, marcar ausencias, cerrar atenciones y bloquear su agenda. |
| **Administrador** | Gestionar barberos, servicios, precios, duraciones, asignaciones, horarios y bloqueos de todos; consultar información general; realizar excepciones y corregir cobros con historial. |

---

## 4. Requisitos funcionales

| ID | Requisito |
| :--- | :--- |
| **RF-01** | Registrar clientes con correo electrónico y contraseña e iniciar sesión. |
| **RF-02** | Administrar catálogo de servicios con precio de referencia, duración y estado activo. |
| **RF-03** | Administrar barberos, servicios habilitados y bloques laborales por día. |
| **RF-04** | Mostrar reserva en orden: servicio $\rightarrow$ barbero habilitado $\rightarrow$ fecha $\rightarrow$ hora. |
| **RF-05** | Permitir reservar para los próximos siete días calendario, incluido el actual, con confirmación automática si hay disponibilidad. |
| **RF-06** | Permitir cancelación y reprogramación del cliente hasta dos horas antes; excepción administrativa. |
| **RF-07** | Permitir al barbero crear reservas en su propia agenda para clientes con cuenta activa, buscándolos por nombre o correo electrónico. |
| **RF-08** | Registrar atenciones sin turno vinculadas a cliente registrado u ocasional; advertir si hay reservas próximas. |
| **RF-09** | Cerrar la atención y registrar servicio efectivamente realizado, importe y medio de pago en una operación. |
| **RF-10** | Permitir marcar inasistencia luego de diez minutos sin liberar automáticamente el horario reservado. |
| **RF-11** | Permitir bloquear agenda propia o ajena según rol; informar y cancelar reservas afectadas previa confirmación. |
| **RF-12** | Enviar correos de confirmación, cancelación y reprogramación, y recordatorio 24 horas antes cuando corresponda. |
| **RF-13** | Consultar agenda, historial e ingresos por barbero; el administrador consulta información general. |
| **RF-14** | Permitir al administrador corregir cobros, conservando importe anterior, nuevo, autor y fecha. |
| **RF-15** | Conservar historial de turnos cancelados y de servicios/barberos desactivados. |

---

## 5. Requisitos no funcionales

| ID | Criterio |
| :--- | :--- |
| **RNF-01** | Aplicación web adaptable a computadora y teléfono; interfaz sencilla. |
| **RNF-02** | Control de acceso en servidor según rol y pertenencia del recurso. |
| **RNF-03** | Contraseñas almacenadas mediante hash seguro; conexión HTTPS en despliegue. |
| **RNF-04** | Operaciones críticas de reserva, bloqueo/cancelación y cierre/cobro con integridad transaccional. |
| **RNF-05** | Evitar reservas duplicadas o solapadas ante solicitudes simultáneas. |
| **RNF-06** | Fechas y horas interpretadas según zona horaria local de la barbería; persistencia consistente. |
| **RNF-07** | Los errores del correo no deben anular reservas o cancelaciones ya guardadas. |
| **RNF-08** | Copias de seguridad periódicas y registro básico de errores. |

---

## 6. Reglas de negocio

| ID | Regla confirmada / criterio |
| :--- | :--- |
| **RN-01** | Cada reserva contiene un único servicio y un barbero específico. |
| **RN-02** | Solo se ofrecen barberos habilitados para el servicio elegido. |
| **RN-03** | La ventana comprende hoy y los seis días calendario siguientes. |
| **RN-04** | Se permiten reservas el mismo día para horarios futuros disponibles. |
| **RN-05** | Los inicios de turno se ofrecen cada 15 minutos, respetando la duración completa del servicio. |
| **RN-06** | La disponibilidad respeta bloques laborales, reservas confirmadas y bloqueos; no se admiten solapamientos entre reservas del mismo barbero. |
| **RN-07** | El horario general de atención es lunes a sábado, 08:00-20:00, sujeto a la agenda particular del barbero. |
| **RN-08** | Clientes cancelan o reprograman hasta 2 horas antes; administrador puede exceptuar ese límite. |
| **RN-09** | Tras 10 minutos de tolerancia, el barbero puede marcar ausente; el período originalmente reservado no se libera automáticamente. |
| **RN-10** | El barbero puede registrar una atención espontánea con advertencia de conflicto próximo y decisión manual. |
| **RN-11** | Al finalizar, se guarda servicio realizado, importe real y medio de pago (efectivo, transferencia o tarjeta). |
| **RN-12** | El precio de referencia no limita descuentos o recargos en el cobro real. |
| **RN-13** | Bloquear un período con reservas requiere mostrar las afectadas y confirmar su cancelación. |
| **RN-14** | Los turnos cancelados se conservan en historial; no se eliminan físicamente. |
| **RN-15** | Si el cliente no tiene cuenta, el barbero solicita al administrador que la cree antes de reservar. |
| **RN-16** | Los recordatorios se envían 24 horas antes; si se reserva con menos de 24 horas, solo se envía confirmación. |

---

## 7. Casos de uso principales

| Caso | Actor | Resultado |
| :--- | :--- | :--- |
| **CU-01 Reservar** | Cliente / barbero | Turno confirmado si existe disponibilidad; aviso de confirmación si hay correo. |
| **CU-02 Reprogramar** | Cliente / barbero / administrador | Nueva franja validada y reserva actualizada; aviso enviado. |
| **CU-03 Cancelar** | Cliente / barbero / administrador | Turno cancelado y conservado en historial. |
| **CU-04 Bloquear agenda** | Barbero / administrador | Bloqueo aplicado; reservas afectadas canceladas tras confirmación. |
| **CU-05 Registrar atención** | Barbero | Atención con o sin reserva registrada con servicio real y cobro. |
| **CU-06 Marcar ausencia** | Barbero | Turno marcado ausente después de tolerancia; franja no liberada. |
| **CU-07 Corregir cobro** | Administrador | Importe corregido con registro de cambio. |
| **CU-08 Consultar reportes** | Barbero / administrador | Vista filtrada por permisos e ingresos calculados sobre cobros. |

---

## 8. Diseño funcional

### 8.1 Flujo de reserva
Seleccionar servicio $\rightarrow$ seleccionar barbero habilitado $\rightarrow$ elegir fecha (hoy + seis días) $\rightarrow$ elegir hora disponible $\rightarrow$ confirmar $\rightarrow$ guardar reserva $\rightarrow$ programar aviso por correo. Antes de guardar se vuelve a verificar la disponibilidad para prevenir colisiones.

Desde la agenda del barbero: buscar cliente con cuenta activa → elegir servicio propio → elegir fecha y hora libres para ambos → revisar y confirmar. El cliente es titular del turno y el barbero queda registrado como creador.

### 8.2 Cálculo de disponibilidad
Para cada fecha, el sistema obtiene los bloques de trabajo del barbero, descuenta bloqueos y períodos ocupados, y propone horas de inicio múltiplos de 15 minutos. Una opción es válida solo si el intervalo completo `[inicio, inicio + duración estimada)` cabe dentro de un bloque laboral y no se superpone con otra reserva confirmada o con un bloqueo. No se utiliza cronómetro.

> **Ejemplo:** Servicio de 30 minutos iniciado a las 09:15 ocupa hasta las 09:45; no se puede reservar otro servicio para ese barbero a las 09:30.

### 8.3 Estados y transiciones

| Estado | Transiciones permitidas / interpretación |
| :--- | :--- |
| **Confirmado** | Puede pasar a cancelado, ausente o atendido; una reprogramación mantiene confirmado y actualiza fecha/hora. |
| **Cancelado** | Estado terminal; conserva motivo y actor. |
| **Ausente** | Estado terminal; solo tras tolerancia; mantiene ocupado el período reservado. |
| **Atendido** | Estado terminal; cierre conjunto con atención y cobro. |

*Los turnos creados por el barbero usan los mismos estados que las reservas autogestionadas. Las atenciones espontáneas pueden registrarse directamente sin reserva previa.*

### 8.4 Bloqueo y cancelación masiva
El barbero selecciona un período de su agenda; el administrador puede seleccionar cualquier barbero. El sistema calcula reservas confirmadas afectadas, presenta una vista previa y solicita confirmación. En una transacción crea el bloqueo y cancela las reservas afectadas con motivo "Ausencia / cierre". Luego encola los correos pertinentes. Si se cancela la confirmación, no se modifica nada.

### 8.5 Atención y cobro
El barbero identifica una reserva o un cliente sin turno; selecciona el servicio realmente prestado (que puede diferir del reservado), ingresa importe real y medio de pago, y confirma. El sistema guarda atención y cobro juntos; si existía reserva, la marca atendida. El administrador puede corregir posteriormente el importe, dejando registro de los valores anterior y nuevo.

### 8.6 Notificaciones

| Evento | Destinatario y contenido |
| :--- | :--- |
| **Confirmación** | Cliente con email: servicio, barbero, fecha y hora. |
| **Recordatorio** | Cliente con email: 24 h antes; no se programa si faltan menos de 24 h. |
| **Cancelación** | Cliente con email: datos del turno y motivo si corresponde. |
| **Reprogramación** | Cliente con email: nueva fecha y hora. |

*Propuesta técnica: registrar una tarea de correo pendiente por evento y procesarla mediante un trabajador programado; guardar estado de envío y permitir reintentos limitados. El resultado del envío no altera el estado del turno. Para clientes sin email, se omite el envío.*

---

## 9. Diseño de datos conceptual

| Entidad | Atributos principales / relaciones |
| :--- | :--- |
| **Usuario** | `id`, `email`, `contraseña_hash`, `rol`, `activo`; cliente y barbero pueden vincularse a usuario. |
| **Cliente** | `id`, `usuario_id` opcional, `nombre`, `teléfono`, `email` opcional; distingue registrado y ocasional. |
| **Barbero** | `id`, `usuario_id`, `nombre`, `activo`. |
| **Servicio** | `id`, `nombre`, `precio_referencia`, `duracion_minutos`, `activo`. |
| **BarberoServicio** | `barbero_id`, `servicio_id`; asociación muchos a muchos. |
| **HorarioLaboral** | `id`, `barbero_id`, `día_semana`, `hora_inicio`, `hora_fin`; varios bloques diarios. |
| **BloqueoAgenda** | `id`, `barbero_id`, `inicio`, `fin`, `motivo`, `creado_por`. |
| **Reserva** | `id`, `cliente_id`, `barbero_id`, `servicio_reservado_id`, `inicio`, `fin`, `estado`, `motivo_cancelación`, `creado_por`. |
| **Atencion** | `id`, `reserva_id` opcional, `cliente_id`, `barbero_id`, `servicio_realizado_id`, `fecha_atención`. |
| **Cobro** | `id`, `atencion_id`, `importe`, `medio_pago`, `registrado_por`, `fecha`. |
| **CorreccionCobro** | `id`, `cobro_id`, `importe_anterior`, `importe_nuevo`, `usuario_id`, `fecha`, `motivo`. |
| **Notificacion** | `id`, `reserva_id`, `tipo`, `email_destino`, `programada_para`, `estado`, `intentos`. |

**Relaciones clave:**  
* Barbero $1:N$ HorarioLaboral y BloqueoAgenda  
* Barbero $N:M$ Servicio  
* Cliente $1:N$ Reserva  
* Reserva $0..1:1$ Atención *(opcional para permitir atención sin turno)*  
* Atención $1:1$ Cobro  
* Cobro $1:N$ CorreccionCobro  
* Reserva $1:N$ Notificacion  

### 9.1 Restricciones e integridad
* La fecha de fin debe ser posterior al inicio; duración y precio de referencia no negativos.
* Solo una atención cerrada por reserva; cada atención tiene un cobro.
* La reserva referencia un servicio habilitado para ese barbero en el momento de crearla.
* Las validaciones de superposición se ejecutan dentro de una transacción con protección ante concurrencia.
* Las correcciones de cobro no borran los registros anteriores; los reportes toman el importe vigente.

---

## 10. Arquitectura y organización

**Arquitectura propuesta:** Aplicación web de tres capas: interfaz (cliente/barbero/administrador), servidor con reglas de negocio y base de datos relacional. Un proceso programado gestiona recordatorios y reintentos de correo. Para el proyecto educativo puede implementarse como aplicación monolítica modular, sin microservicios.

| Módulo | Responsabilidad |
| :--- | :--- |
| **Autenticación y permisos** | Inicio de sesión, roles y acceso a datos. |
| **Configuración** | Servicios, barberos, horarios y asignaciones. |
| **Agenda y reservas** | Disponibilidad, reservas, reprogramación, cancelación, ausencias y bloqueos. |
| **Atenciones y cobros** | Atenciones sin turno, cierre, medios de pago y correcciones. |
| **Notificaciones** | Cola simple de correos y recordatorios. |
| **Consultas** | Historial e ingresos por barbero y administración. |

### 10.1 Orden de implementación recomendado
1. **Incremento 1:** Usuarios, roles, servicios, barberos y horarios.
2. **Incremento 2:** Disponibilidad y reservas.
3. **Incremento 3:** Cancelaciones, reprogramación, bloqueos y ausencias.
4. **Incremento 4:** Atenciones, cobros, correcciones y reportes.
5. **Incremento 5:** Correo y pruebas integrales.

---

## 11. Pruebas de aceptación esenciales

| ID | Escenario esperado |
| :--- | :--- |
| **PA-01** | Una reserva con servicio de 30 min a las 09:15 impide reservar un intervalo superpuesto. |
| **PA-02** | Solo aparecen barberos habilitados para el servicio seleccionado. |
| **PA-03** | El séptimo día calendario, contando hoy como primero, es el último reservable. |
| **PA-04** | Un cliente no puede cancelar faltando menos de 2 horas; administrador sí. |
| **PA-05** | El barbero marca ausente luego de 10 min; no se libera la franja reservada. |
| **PA-06** | Un bloqueo con reservas muestra afectados y cancela solo tras confirmación. |
| **PA-07** | La atención se guarda con servicio real y cobro en una misma operación. |
| **PA-08** | Un fallo SMTP no cancela una reserva confirmada. |
| **PA-09** | Un barbero no puede consultar ingresos de otro barbero. |
| **PA-10** | La corrección de cobro registra valor previo, nuevo, responsable y fecha. |

---

## 12. Riesgos y decisiones resueltas

| Tema | Tratamiento acordado |
| :--- | :--- |
| **Conflictos de agenda** | Intervalos de 15 minutos y verificación del intervalo completo; control transaccional de concurrencia. |
| **Feriados y ausencias** | Bloqueos manuales, con confirmación y cancelación de reservas afectadas. |
| **Clientes sin cuenta** | El barbero solicita al administrador el alta de la cuenta por el canal habitual; luego puede crear la reserva. |
| **Duración real** | No se mide; la duración estimada se usa únicamente para reservar. |
| **Cambios de servicio** | Conservar servicio reservado y registrar servicio efectivamente realizado. |
| **Cobros variables** | Guardar importe real; administrador puede corregir con historial. |
| **Correo electrónico** | SMTP/proveedor y tarea programada; fallas no afectan reservas. |
| **Ventana de reserva** | Siete días calendario, incluyendo hoy; no 168 horas exactas. |

### 12.1 Criterios técnicos propuestos, no decisiones de negocio nuevas
Se recomienda validar los bloqueos sobre intervalos de tiempo con inicio inclusivo y fin exclusivo; conservar fecha/hora y actor de cada operación; definir límites razonables de reintentos de correo; y aplicar índices de base de datos para búsquedas por barbero y fecha. Son decisiones de implementación que pueden ajustarse sin modificar el alcance funcional.

---

## 13. Cierre
El sistema propuesto resuelve los dos problemas iniciales —esperas sin planificación y omisiones administrativas— mediante una agenda web con reservas, control de disponibilidad y registro conjunto de atención/cobro. La segunda versión incorpora correo electrónico, bloqueos por ausencias, administración centralizada y un flujo de reserva *servicio $\rightarrow$ barbero $\rightarrow$ fecha $\rightarrow$ hora*, manteniendo fuera del alcance pagos en línea, facturación electrónica y múltiples sucursales.
