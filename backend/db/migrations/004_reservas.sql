create table reservas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clientes(id),
  barbero_id uuid not null references barberos(id),
  servicio_reservado_id uuid not null references servicios(id),
  inicio timestamptz not null,
  fin timestamptz not null,
  estado text not null default 'confirmada'
    check (estado in ('confirmada', 'cancelada', 'atendida', 'ausente')),
  precio_referencia numeric(12,2) not null check (precio_referencia >= 0),
  creado_por uuid not null references usuarios(id),
  creado_en timestamptz not null default now(),
  check (fin > inicio)
);

create index reservas_barbero_intervalo_idx on reservas (barbero_id, inicio, fin)
  where estado <> 'cancelada';
create index reservas_cliente_intervalo_idx on reservas (cliente_id, inicio, fin)
  where estado <> 'cancelada';
