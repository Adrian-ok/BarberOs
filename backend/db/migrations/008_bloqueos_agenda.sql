create table bloqueos_agenda (
  id uuid primary key default gen_random_uuid(),
  barbero_id uuid not null references barberos(id),
  inicio timestamptz not null,
  fin timestamptz not null check (fin > inicio),
  motivo text not null,
  creado_por uuid not null references usuarios(id),
  creado_en timestamptz not null default clock_timestamp(),
  levantado_en timestamptz
);

create index bloqueos_agenda_barbero_intervalo_idx on bloqueos_agenda (barbero_id, inicio, fin);
