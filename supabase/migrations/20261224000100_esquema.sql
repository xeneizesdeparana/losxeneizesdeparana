-- =====================================================================
-- Etapa 2 · Esquema base: tablas, relaciones, índices y restricciones
-- =====================================================================
-- Los importes se guardan en pesos con dos decimales. La hora de referencia
-- para períodos y vencimientos es siempre la de Argentina.

create or replace function public.hoy_argentina()
returns date language sql stable set search_path = ''
as $$ select (now() at time zone 'America/Argentina/Buenos_Aires')::date $$;

-- Referencia para Mercado Pago. Solo letras: la API de Suscripciones rechaza
-- referencias que parezcan una tarjeta, un teléfono o un documento, y un UUID
-- puede contener por azar una tira larga de dígitos.
create or replace function public.nueva_referencia(prefijo text)
returns text language sql volatile set search_path = ''
as $$ select prefijo || '-' || translate(replace(gen_random_uuid()::text, '-', ''), '0123456789', 'ghijklmnop') $$;

create table public.configuracion (
  id boolean primary key default true check (id),
  dia_vencimiento smallint not null default 10 check (dia_vencimiento between 1 and 28)
);
insert into public.configuracion default values;

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  descripcion text not null default '',
  importe_mensual numeric(12,2) not null check (importe_mensual > 0),
  beneficios text[] not null default '{}',
  activa boolean not null default true
);

create table public.afiliados (
  id uuid primary key default gen_random_uuid(),
  -- "restrict": borrar un usuario no puede llevarse puesto el historial de pagos.
  user_id uuid unique references auth.users(id) on delete restrict,
  -- Correlativo que asigna la base al dar de alta. "always" impide escribirlo a mano.
  numero_afiliado integer not null unique generated always as identity,
  nombre text not null,
  apellido text not null,
  email text not null,
  categoria_id uuid not null references public.categorias(id) on delete restrict,
  estado text not null default 'activo' check (estado in ('activo','suspendido','baja')),
  fecha_alta date not null default public.hoy_argentina()
);
create index afiliados_categoria_idx on public.afiliados(categoria_id);

create table public.cuotas (
  id uuid primary key default gen_random_uuid(),
  afiliado_id uuid not null references public.afiliados(id) on delete restrict,
  categoria_id uuid not null references public.categorias(id) on delete restrict,
  periodo_mes smallint not null check (periodo_mes between 1 and 12),
  periodo_anio smallint not null check (periodo_anio between 2020 and 2100),
  -- Copia del precio al generar la cuota: no cambia si después cambia la categoría.
  importe numeric(12,2) not null check (importe > 0),
  estado text not null default 'pendiente'
    check (estado in ('pendiente','en_proceso','pagada','vencida')),
  fecha_vencimiento date not null,
  fecha_pago timestamptz,
  unique (afiliado_id, periodo_anio, periodo_mes),
  check ((estado = 'pagada') = (fecha_pago is not null))
);
create index cuotas_categoria_idx on public.cuotas(categoria_id);
create index cuotas_por_vencer_idx on public.cuotas(fecha_vencimiento) where estado = 'pendiente';

create table public.suscripciones (
  id uuid primary key default gen_random_uuid(),
  afiliado_id uuid not null references public.afiliados(id) on delete restrict,
  categoria_id uuid not null references public.categorias(id) on delete restrict,
  identificador_mercado_pago text unique,
  referencia_externa text not null unique default public.nueva_referencia('sus'),
  estado text not null default 'pendiente'
    check (estado in ('pendiente','activa','pausada','cancelada')),
  importe numeric(12,2) not null check (importe > 0),
  email_pagador text not null,
  url_adhesion text,
  medio_pago text,
  proximo_cobro timestamptz,
  fecha_alta timestamptz not null default now(),
  fecha_autorizacion timestamptz,
  fecha_cancelacion timestamptz,
  actualizado_proveedor timestamptz
);
-- Un afiliado tiene como máximo una suscripción viva: es la barrera de fondo
-- contra dos débitos automáticos simultáneos.
create unique index suscripciones_una_viva_idx on public.suscripciones(afiliado_id)
  where estado in ('pendiente','activa','pausada');
create index suscripciones_afiliado_idx on public.suscripciones(afiliado_id);
create index suscripciones_categoria_idx on public.suscripciones(categoria_id);

create table public.pagos (
  id uuid primary key default gen_random_uuid(),
  cuota_id uuid not null references public.cuotas(id) on delete restrict,
  afiliado_id uuid not null references public.afiliados(id) on delete restrict,
  proveedor text not null default 'mercado_pago',
  modalidad text not null check (modalidad in ('manual','suscripcion')),
  -- manual: id de la orden (ORD…). suscripcion: id del cobro recurrente.
  identificador_operacion text,
  -- id del pago concreto que Mercado Pago muestra en el comprobante.
  identificador_pago text,
  identificador_suscripcion text,
  referencia_externa text unique,
  importe numeric(12,2) not null check (importe > 0),
  estado text not null default 'creado' check (estado in (
    'creado','en_proceso','aprobado','rechazado','cancelado',
    'reintegrado','contracargo',
    'duplicado',   -- cobro real sobre una cuota ya paga: hay que devolverlo
    'observado'    -- cobro real que no coincide con lo esperado: revisar
  )),
  estado_detalle text,
  intento integer,
  -- El débito falló pero Mercado Pago va a volver a intentarlo.
  reintentara boolean not null default false,
  url_checkout text,
  vence_en timestamptz,
  fecha_creacion timestamptz not null default now(),
  fecha_confirmacion timestamptz,
  actualizado_proveedor timestamptz,
  unique (proveedor, modalidad, identificador_operacion)
);
-- Regla central: una cuota no puede tener dos pagos aprobados.
create unique index pagos_un_aprobado_por_cuota_idx on public.pagos(cuota_id) where estado = 'aprobado';
-- Y tampoco dos checkouts manuales abiertos a la vez.
create unique index pagos_un_manual_abierto_idx on public.pagos(cuota_id)
  where modalidad = 'manual' and estado in ('creado','en_proceso');
create index pagos_afiliado_idx on public.pagos(afiliado_id, fecha_creacion desc);
create index pagos_cuota_idx on public.pagos(cuota_id);
create index pagos_identificador_pago_idx on public.pagos(identificador_pago);

create table public.webhook_eventos (
  id uuid primary key default gen_random_uuid(),
  proveedor text not null default 'mercado_pago',
  identificador_evento text not null,
  tipo_evento text not null,
  recurso_id text,
  fecha_recepcion timestamptz not null default now(),
  procesado boolean not null default false,
  resultado text,
  error text,
  intentos integer not null default 1,
  fecha_procesado timestamptz,
  unique (proveedor, identificador_evento)
);
create index webhook_eventos_sin_procesar_idx on public.webhook_eventos(fecha_recepcion) where not procesado;

-- Situaciones que una persona tiene que revisar (duplicados, importes distintos…).
create table public.incidencias (
  id uuid primary key default gen_random_uuid(),
  fecha timestamptz not null default now(),
  tipo text not null,
  pago_id uuid references public.pagos(id) on delete restrict,
  suscripcion_id uuid references public.suscripciones(id) on delete restrict,
  recurso_id text,
  detalle jsonb not null default '{}',
  resuelta boolean not null default false
);
create unique index incidencias_abiertas_idx on public.incidencias(tipo, recurso_id) where not resuelta;
create index incidencias_pago_idx on public.incidencias(pago_id);
create index incidencias_suscripcion_idx on public.incidencias(suscripcion_id);
