alter table clientes alter column usuario_id drop not null;

alter table atenciones
  add column solicitud_id uuid,
  add constraint atenciones_solicitud_sin_reserva check (solicitud_id is null or reserva_id is null),
  add constraint atenciones_solicitud_unica unique (registrado_por, solicitud_id);
