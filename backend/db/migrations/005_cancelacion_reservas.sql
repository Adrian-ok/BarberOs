alter table reservas
  add column motivo_cancelacion text,
  add column cancelado_por uuid references usuarios(id),
  add constraint reservas_motivo_cancelacion_valido check (
    motivo_cancelacion is null or (
      char_length(motivo_cancelacion) between 1 and 500
      and motivo_cancelacion ~ '[^[:space:]]'
    )
  ),
  add constraint reservas_cancelacion_coherente check (
    (motivo_cancelacion is null) = (cancelado_por is null)
    and (motivo_cancelacion is null or estado = 'cancelada')
  );
