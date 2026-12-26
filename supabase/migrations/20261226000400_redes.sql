-- Redes sociales de la peña: se ven al pie de la app y en el ingreso, también sin cuenta.
-- Cada enlace solo puede ir a su red. Vacío: esa red no se muestra.
alter table public.estado_app
  add column redes_titulo text not null default '¿Nos seguís en las redes?' check (btrim(redes_titulo) <> '' and length(redes_titulo) <= 60),
  add column red_facebook text default 'https://www.facebook.com/xeneizesdeparana' check (red_facebook ~ '^https://www\.facebook\.com/[^\s]+$' and length(red_facebook) <= 300),
  add column red_tiktok text default 'https://www.tiktok.com/@losxeneizes_deparana' check (red_tiktok ~ '^https://(www|vm|vt)\.tiktok\.com/[^\s]+$' and length(red_tiktok) <= 300),
  add column red_instagram text default 'https://www.instagram.com/losxeneizes_deparana' check (red_instagram ~ '^https://www\.instagram\.com/[^\s]+$' and length(red_instagram) <= 300);

create or replace function public.ver_estado_app()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mantenimiento', case when mantenimiento then jsonb_build_object('titulo', mantenimiento_titulo, 'texto', mantenimiento_texto) end,
    'aviso', case when aviso_activo and now() >= aviso_desde and now() < aviso_hasta
                  then jsonb_build_object('id', aviso_id, 'titulo', aviso_titulo, 'texto', aviso_texto, 'cada_horas', aviso_cada_horas) end,
    'redes', jsonb_build_object('titulo', redes_titulo, 'facebook', red_facebook, 'tiktok', red_tiktok, 'instagram', red_instagram))
    from public.estado_app
$$;

create function public.guardar_redes(p_admin uuid, p_titulo text, p_facebook text, p_tiktok text, p_instagram text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.estado_app; n public.estado_app;
begin
  perform public.exigir_permiso(p_admin, 'noticias');
  select * into v from public.estado_app where unica for update;
  update public.estado_app set redes_titulo = btrim(p_titulo), red_facebook = nullif(p_facebook, ''), red_tiktok = nullif(p_tiktok, ''), red_instagram = nullif(p_instagram, '')
   where unica returning * into n;
  if (v.redes_titulo, v.red_facebook, v.red_tiktok, v.red_instagram) is not distinct from (n.redes_titulo, n.red_facebook, n.red_tiktok, n.red_instagram) then return; end if;
  perform public.anotar_diferencias('redes',
    jsonb_build_object('titulo', v.redes_titulo, 'red_facebook', v.red_facebook, 'red_tiktok', v.red_tiktok, 'red_instagram', v.red_instagram),
    jsonb_build_object('titulo', n.redes_titulo, 'red_facebook', n.red_facebook, 'red_tiktok', n.red_tiktok, 'red_instagram', n.red_instagram));
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

revoke execute on function public.guardar_redes(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.guardar_redes(uuid, text, text, text, text) to service_role;
