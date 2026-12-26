-- Cada cuánto vuelve a salir el aviso en pantalla: null = una sola vez, 0 = cada vez que entran, n = cada n horas.
alter table public.estado_app add column aviso_cada_horas int check (aviso_cada_horas between 0 and 720);


-- El aviso se muestra entre un día y hora y otro. Lo que estaba en días enteros pasa a ir de 00:00 a 00:00 del día siguiente.
alter table public.estado_app drop constraint estado_app_check;
alter table public.estado_app
  alter column aviso_desde type timestamptz using aviso_desde::timestamp at time zone 'America/Argentina/Buenos_Aires',
  alter column aviso_hasta type timestamptz using (aviso_hasta + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires',
  add constraint estado_app_aviso_completo check (not aviso_activo or (aviso_titulo <> '' and aviso_texto <> '' and aviso_desde is not null and aviso_hasta is not null and aviso_hasta > aviso_desde));

create or replace function public.ver_estado_app()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mantenimiento', case when mantenimiento then jsonb_build_object('titulo', mantenimiento_titulo, 'texto', mantenimiento_texto) end,
    'aviso', case when aviso_activo and now() >= aviso_desde and now() < aviso_hasta
                  then jsonb_build_object('id', aviso_id, 'titulo', aviso_titulo, 'texto', aviso_texto, 'cada_horas', aviso_cada_horas) end)
    from public.estado_app
$$;

create function public.texto_dia_hora(p timestamptz)
returns text language sql stable set search_path = '' as $$
  select to_char(p at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY HH24:MI')
$$;
create function public.texto_repeticion(p_horas int)
returns text language sql immutable set search_path = '' as $$
  select case when p_horas is null then 'Una sola vez' when p_horas = 0 then 'Cada vez que entran'
    when p_horas = 24 then 'Cada día' when p_horas % 24 = 0 then 'Cada ' || p_horas / 24 || ' días'
    when p_horas = 1 then 'Cada hora' else 'Cada ' || p_horas || ' horas' end
$$;

-- El último dato es opcional para que la función publicada siga andando hasta que se actualice.
drop function public.guardar_aviso(uuid, boolean, text, text, date, date);
create function public.guardar_aviso(p_admin uuid, p_activo boolean, p_titulo text, p_texto text, p_desde timestamptz, p_hasta timestamptz, p_cada_horas int default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.estado_app;
begin
  perform public.exigir_permiso(p_admin, 'general');
  select * into v from public.estado_app where unica for update;
  if (v.aviso_activo, v.aviso_titulo, v.aviso_texto, v.aviso_desde, v.aviso_hasta, v.aviso_cada_horas)
     is not distinct from (p_activo, p_titulo, p_texto, p_desde, p_hasta, p_cada_horas) then return; end if;
  update public.estado_app set aviso_activo = p_activo, aviso_titulo = p_titulo, aviso_texto = p_texto, aviso_desde = p_desde, aviso_hasta = p_hasta, aviso_cada_horas = p_cada_horas,
    aviso_id = case when p_activo and (not v.aviso_activo or (v.aviso_titulo, v.aviso_texto) is distinct from (p_titulo, p_texto)) then gen_random_uuid() else aviso_id end
   where unica;
  perform public.anotar_diferencias('aviso',
    jsonb_build_object('activo', v.aviso_activo, 'titulo', v.aviso_titulo, 'texto', v.aviso_texto, 'desde', public.texto_dia_hora(v.aviso_desde), 'hasta', public.texto_dia_hora(v.aviso_hasta), 'repeticion', public.texto_repeticion(v.aviso_cada_horas)),
    jsonb_build_object('activo', p_activo, 'titulo', p_titulo, 'texto', p_texto, 'desde', public.texto_dia_hora(p_desde), 'hasta', public.texto_dia_hora(p_hasta), 'repeticion', public.texto_repeticion(p_cada_horas)));
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

revoke execute on function public.texto_dia_hora(timestamptz), public.texto_repeticion(int), public.guardar_aviso(uuid, boolean, text, text, timestamptz, timestamptz, int) from public, anon, authenticated;
grant execute on function public.texto_dia_hora(timestamptz), public.texto_repeticion(int), public.guardar_aviso(uuid, boolean, text, text, timestamptz, timestamptz, int) to service_role;
