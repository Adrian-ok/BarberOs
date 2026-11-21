create table barbero_servicios (
  barbero_id uuid not null references barberos(id),
  servicio_id uuid not null references servicios(id),
  primary key (barbero_id, servicio_id)
);

create table horarios_laborales (
  id uuid primary key default gen_random_uuid(),
  barbero_id uuid not null references barberos(id),
  dia_semana smallint not null check (dia_semana between 1 and 6),
  hora_inicio time(0) not null,
  hora_fin time(0) not null,
  check (hora_inicio >= time '08:00' and hora_fin <= time '20:00'),
  check (hora_fin > hora_inicio),
  check (extract(second from hora_inicio) = 0 and extract(second from hora_fin) = 0),
  unique (barbero_id, dia_semana, hora_inicio)
);
