create table servicios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (nombre = btrim(nombre) and char_length(nombre) between 2 and 120),
  precio_referencia numeric(12, 2) not null check (precio_referencia between 0 and 9999999999.99),
  duracion_minutos integer not null check (duracion_minutos > 0),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create unique index servicios_nombre_lower_idx on servicios (lower(btrim(nombre)));
