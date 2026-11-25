create table atenciones (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid unique references reservas(id),
  cliente_id uuid not null references clientes(id),
  barbero_id uuid not null references barberos(id),
  servicio_realizado_id uuid not null references servicios(id),
  precio_referencia numeric(12,2) not null check (precio_referencia >= 0),
  observacion text check (
    observacion is null or (
      char_length(observacion) between 1 and 500 and observacion ~ '[^[:space:]]'
    )
  ),
  registrado_por uuid not null references usuarios(id),
  fecha_atencion timestamptz not null default now()
);

create table cobros (
  id uuid primary key default gen_random_uuid(),
  atencion_id uuid not null unique references atenciones(id),
  importe numeric(12,2) not null check (importe >= 0),
  medio_pago text not null check (medio_pago in ('efectivo', 'transferencia', 'tarjeta')),
  registrado_por uuid not null references usuarios(id),
  fecha timestamptz not null default now()
);
