-- =====================================================================
-- Pantalla de mantenimiento y aviso en pantalla (solo administración general)
-- =====================================================================
create table public.estado_app (
  unica boolean primary key default true check (unica),
  mantenimiento boolean not null default false,
  mantenimiento_titulo text not null default 'Estamos marcando la cancha' check (char_length(mantenimiento_titulo) between 1 and 60),
  mantenimiento_texto text not null default 'La app está en mantenimiento. Volvé a entrar en un rato.' check (char_length(mantenimiento_texto) between 1 and 600),
  aviso_activo boolean not null default false,
  aviso_titulo text not null default '' check (char_length(aviso_titulo) <= 60),
  aviso_texto text not null default '' check (char_length(aviso_texto) <= 600),
  aviso_desde date,
  aviso_hasta date,
  aviso_id uuid not null default gen_random_uuid(),  -- cambia cuando hay que volver a mostrarlo
  check (not aviso_activo or (aviso_titulo <> '' and aviso_texto <> '' and aviso_desde is not null and aviso_hasta >= aviso_desde))
);
insert into public.estado_app default values;
alter table public.estado_app enable row level security;
revoke all on public.estado_app from anon, authenticated;
grant select on public.estado_app to authenticated;
grant select, update on public.estado_app to service_role;
create policy "solo la general" on public.estado_app for select to authenticated using ((select public.puedo('general')));

-- Lo que necesita saber cualquiera que abre la app, con o sin sesión.
create function public.ver_estado_app()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mantenimiento', case when mantenimiento then jsonb_build_object('titulo', mantenimiento_titulo, 'texto', mantenimiento_texto) end,
    'aviso', case when aviso_activo and public.hoy_argentina() between aviso_desde and aviso_hasta
                  then jsonb_build_object('id', aviso_id, 'titulo', aviso_titulo, 'texto', aviso_texto) end)
    from public.estado_app
$$;

-- En mantenimiento solo opera la general. Los avisos de Mercado Pago y las tareas diarias no pasan por acá.
create function public.exigir_app_abierta(p_user uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (select mantenimiento from public.estado_app) and not public.tiene_permiso(p_user, 'general') then
    raise exception 'en_mantenimiento';
  end if;
end $$;

create function public.anotar_diferencias(p_tema text, p_antes jsonb, p_despues jsonb)
returns void language sql security definer set search_path = '' as $$
  select public.anotar(p_tema, '', null, jsonb_object_agg(k, p_antes -> k), jsonb_object_agg(k, p_despues -> k))
    from jsonb_object_keys(p_despues) k where (p_antes -> k) is distinct from (p_despues -> k)
$$;

create function public.guardar_mantenimiento(p_admin uuid, p_activo boolean, p_titulo text, p_texto text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.estado_app;
begin
  perform public.exigir_permiso(p_admin, 'general');
  select * into v from public.estado_app where unica for update;
  if (v.mantenimiento, v.mantenimiento_titulo, v.mantenimiento_texto) is not distinct from (p_activo, p_titulo, p_texto) then return; end if;
  update public.estado_app set mantenimiento = p_activo, mantenimiento_titulo = p_titulo, mantenimiento_texto = p_texto where unica;
  perform public.anotar_diferencias('mantenimiento',
    jsonb_build_object('activo', v.mantenimiento, 'titulo', v.mantenimiento_titulo, 'texto', v.mantenimiento_texto),
    jsonb_build_object('activo', p_activo, 'titulo', p_titulo, 'texto', p_texto));
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

create function public.guardar_aviso(p_admin uuid, p_activo boolean, p_titulo text, p_texto text, p_desde date, p_hasta date)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.estado_app;
begin
  perform public.exigir_permiso(p_admin, 'general');
  select * into v from public.estado_app where unica for update;
  if (v.aviso_activo, v.aviso_titulo, v.aviso_texto, v.aviso_desde, v.aviso_hasta) is not distinct from (p_activo, p_titulo, p_texto, p_desde, p_hasta) then return; end if;
  update public.estado_app set aviso_activo = p_activo, aviso_titulo = p_titulo, aviso_texto = p_texto, aviso_desde = p_desde, aviso_hasta = p_hasta,
    aviso_id = case when p_activo and (not v.aviso_activo or (v.aviso_titulo, v.aviso_texto) is distinct from (p_titulo, p_texto)) then gen_random_uuid() else aviso_id end
   where unica;
  perform public.anotar_diferencias('aviso',
    jsonb_build_object('activo', v.aviso_activo, 'titulo', v.aviso_titulo, 'texto', v.aviso_texto, 'fecha_desde', v.aviso_desde, 'fecha_hasta', v.aviso_hasta),
    jsonb_build_object('activo', p_activo, 'titulo', p_titulo, 'texto', p_texto, 'fecha_desde', p_desde, 'fecha_hasta', p_hasta));
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

revoke execute on function public.ver_estado_app(), public.exigir_app_abierta(uuid), public.anotar_diferencias(text, jsonb, jsonb), public.guardar_mantenimiento(uuid, boolean, text, text),
  public.guardar_aviso(uuid, boolean, text, text, date, date) from public, anon, authenticated;
grant execute on function public.ver_estado_app() to anon, authenticated, service_role;
grant execute on function public.exigir_app_abierta(uuid), public.anotar_diferencias(text, jsonb, jsonb), public.guardar_mantenimiento(uuid, boolean, text, text),
  public.guardar_aviso(uuid, boolean, text, text, date, date) to service_role;
