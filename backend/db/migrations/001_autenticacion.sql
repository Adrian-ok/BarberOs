create table usuarios (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  rol text not null check (rol in ('cliente', 'barbero', 'administrador')),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create unique index usuarios_email_lower_idx on usuarios (lower(email));

create table clientes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null unique references usuarios(id) on delete cascade,
  nombre text not null,
  telefono text not null,
  creado_en timestamptz not null default now()
);

create table barberos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null unique references usuarios(id) on delete cascade,
  nombre text not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
