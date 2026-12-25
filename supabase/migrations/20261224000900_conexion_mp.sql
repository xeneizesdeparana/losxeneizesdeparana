-- =====================================================================
-- Conexión de Mercado Pago desde el panel e historial reservado
-- =====================================================================

-- ------------------------------------------------ Historial de la general
-- Lo que hace la administración general lo ve solo ella. Se marca al anotarlo.
alter table public.cambios add column de_general boolean not null default false;
update public.cambios set de_general = true
 where actor_id in (select user_id from public.administradores where general);
alter policy "historial para la administracion" on public.cambios
  using ((select public.puedo('general')) or (not de_general and (select public.puedo('cambios'))));

create or replace function public.anotar(
  p_tema text, p_sujeto text, p_afiliado uuid, p_antes jsonb, p_despues jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := nullif(current_setting('pena.actor', true), '')::uuid;
begin
  insert into public.cambios (origen, actor_id, actor, afiliado_id, tema, sujeto, antes, despues, de_general)
  values (coalesce(nullif(current_setting('pena.origen', true), ''), 'sistema'), v_actor,
    coalesce((select nullif(btrim(nombre || ' ' || apellido), '') from public.solicitudes where user_id = v_actor),
             (select email from auth.users where id = v_actor), ''),
    p_afiliado, p_tema, p_sujeto, coalesce(p_antes, '{}'), coalesce(p_despues, '{}'),
    exists (select 1 from public.administradores where user_id = v_actor and general));
end $$;

-- ------------------------------------------------------ Bloque de permiso
alter table public.administradores drop constraint permisos_check;
alter table public.administradores add constraint permisos_check check (permisos <@ array[
  'pagos','vencimientos','cuotas','importes','categorias','fichas','solicitudes','reglas','cambios',
  'mercado_pago'  -- conectar la cuenta donde se cobra
]::text[]);

-- ---------------------------------------------------------------- Conexión
-- Una sola cuenta cobra. Los permisos que entrega Mercado Pago llegan ya cifrados
-- por la Edge Function; la llave sale de un secreto que no está en la base.
create table public.conexion_mp (
  unica boolean primary key default true check (unica),
  cuenta text not null,
  nombre text not null default '',
  prueba boolean not null default false,
  acceso text not null,
  refresco text,
  vence timestamptz not null,
  caida boolean not null default false,
  renovando timestamptz,
  conectada_por uuid,
  conectada_en timestamptz not null default now()
);
create table public.intentos_conexion_mp (
  estado text primary key,
  user_id uuid not null,
  creado timestamptz not null default now()
);
alter table public.conexion_mp enable row level security;
alter table public.intentos_conexion_mp enable row level security;
revoke all on public.conexion_mp, public.intentos_conexion_mp from anon, authenticated;
grant all on public.conexion_mp, public.intentos_conexion_mp to service_role;

-- La general habilita a quien conecta, pero no conecta: acá no alcanza con ser general.
create function public.conecta_mp(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.administradores where user_id = p_user and not general and 'mercado_pago' = any(permisos))
$$;

-- Plata en camino hacia la cuenta conectada: cambiarla dejaría esos cobros sin seguimiento.
create function public.hay_cobros_abiertos_mp()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.suscripciones where estado in ('pendiente','activa','pausada'))
      or exists (select 1 from public.pagos where proveedor = 'mercado_pago' and modalidad in ('manual','suscripcion')
        and (estado = 'en_proceso' or (estado = 'creado' and coalesce(vence_en, fecha_creacion + interval '2 minutes') > now())))
$$;

create function public.iniciar_conexion_mp(p_admin uuid, p_estado text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_administrador(p_admin);
  if not public.conecta_mp(p_admin) then raise exception 'sin_permiso'; end if;
  delete from public.intentos_conexion_mp where user_id = p_admin or creado < now() - interval '15 minutes';
  insert into public.intentos_conexion_mp (estado, user_id) values (p_estado, p_admin);
end $$;

-- Sirve una sola vez, por 15 minutos y mientras la persona conserve el permiso.
create function public.tomar_intento_mp(p_estado text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  delete from public.intentos_conexion_mp where estado = p_estado and creado > now() - interval '15 minutes' returning user_id into v;
  return case when public.conecta_mp(v) then v end;
end $$;

create function public.guardar_conexion_mp(
  p_user uuid, p_cuenta text, p_nombre text, p_prueba boolean, p_acceso text, p_refresco text, p_vence timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.conexion_mp;
begin
  perform public.exigir_administrador(p_user);
  if not public.conecta_mp(p_user) then raise exception 'sin_permiso'; end if;
  select * into v from public.conexion_mp for update;
  if v.cuenta <> p_cuenta and public.hay_cobros_abiertos_mp() then raise exception 'cuenta_distinta'; end if;
  insert into public.conexion_mp (cuenta, nombre, prueba, acceso, refresco, vence, conectada_por)
  values (p_cuenta, p_nombre, p_prueba, p_acceso, p_refresco, p_vence, p_user)
  on conflict (unica) do update set cuenta = excluded.cuenta, nombre = excluded.nombre, prueba = excluded.prueba,
    acceso = excluded.acceso, refresco = excluded.refresco, vence = excluded.vence, caida = false, renovando = null,
    conectada_por = excluded.conectada_por, conectada_en = now();
  perform public.anotar('mercado_pago_conectado', '', null,
    case when v.cuenta is not null then jsonb_build_object('cuenta_mp', concat_ws(', ', nullif(v.nombre, ''), v.cuenta)) end,
    jsonb_build_object('cuenta_mp', concat_ws(', ', nullif(p_nombre, ''), p_cuenta)));
end $$;

create function public.credencial_mp()
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) from public.conexion_mp c
$$;

-- El permiso para renovar se usa una sola vez: que lo intente un proceso por vez.
create function public.reservar_renovacion_mp()
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.conexion_mp set renovando = now()
   where refresco is not null and (renovando is null or renovando < now() - interval '10 minutes');
  return found;
end $$;
create function public.renovar_conexion_mp(p_cuenta text, p_anterior text, p_acceso text, p_refresco text, p_vence timestamptz)
returns void language sql security definer set search_path = '' as $$
  update public.conexion_mp set acceso = p_acceso, refresco = p_refresco, vence = p_vence, caida = false, renovando = null
   where cuenta = p_cuenta and acceso = p_anterior
$$;
create function public.marcar_conexion_mp(p_acceso text, p_caida boolean)
returns void language sql security definer set search_path = '' as $$
  update public.conexion_mp set caida = p_caida where acceso = p_acceso and caida <> p_caida
$$;

create function public.exigir_gestion_mp(p_admin uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.exigir_permiso(p_admin, 'mercado_pago');
end $$;

-- Lo que muestra el panel. Nunca incluye los permisos guardados.
create function public.estado_conexion_mp(p_admin uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_gestion_mp(p_admin);
  return jsonb_build_object('puede_conectar', public.conecta_mp(p_admin), 'conexion', (
    select jsonb_build_object('cuenta', c.cuenta, 'nombre', c.nombre, 'prueba', c.prueba, 'caida', c.caida or c.vence < now(),
      'desde', c.conectada_en, 'por', coalesce((select btrim(nombre || ' ' || apellido) from public.solicitudes where user_id = c.conectada_por), ''))
    from public.conexion_mp c));
end $$;

-- Adhesiones sin terminar, que se cancelan antes de desconectar.
create function public.preparar_desconexion_mp(p_admin uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_gestion_mp(p_admin);
  if exists (select 1 from public.suscripciones where estado in ('activa','pausada')) then raise exception 'debitos_activos'; end if;
  update public.suscripciones set estado = 'cancelada', fecha_cancelacion = now()
   where estado = 'pendiente' and identificador_mercado_pago is null and fecha_alta < now() - interval '1 minute';
  return coalesce((select jsonb_agg(identificador_mercado_pago) from public.suscripciones
    where estado = 'pendiente' and identificador_mercado_pago is not null), '[]');
end $$;
create function public.desconectar_mp(p_admin uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.conexion_mp;
begin
  perform public.exigir_gestion_mp(p_admin);
  if public.hay_cobros_abiertos_mp() then raise exception 'cobros_abiertos'; end if;
  delete from public.conexion_mp returning * into v;
  if v.cuenta is null then return; end if;
  perform public.anotar('mercado_pago_desconectado', '', null, null,
    jsonb_build_object('cuenta_mp', concat_ws(', ', nullif(v.nombre, ''), v.cuenta)));
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.mi_afiliado_id(), public.es_administrador(), public.hoy_argentina(), public.seguimiento(int), public.puedo(text) to authenticated;
grant execute on all functions in schema public to service_role;
