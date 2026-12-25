-- =====================================================================
-- Sección Social: noticias de la peña
-- =====================================================================
-- Los enlaces solo pueden ir a Instagram: así una noticia no puede llevar a otro sitio.

create table public.noticias (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (btrim(titulo) <> '' and length(titulo) <= 120),
  texto text not null check (btrim(texto) <> '' and length(texto) <= 5000),
  instagram text check (instagram ~ '^https://www\.instagram\.com/[^\s]+$'),
  publicada boolean not null default false,
  fecha_creacion timestamptz not null default now(),
  -- Primera vez que se publicó. Editarla u ocultarla no la cambia de lugar.
  fecha_publicacion timestamptz,
  check (not publicada or fecha_publicacion is not null)
);
create index noticias_fecha_idx on public.noticias(fecha_publicacion desc) where publicada;

-- El botón es el mismo en todas. Lleva al enlace de la noticia o, si no tiene, al general.
alter table public.configuracion
  add column noticias_boton text not null default 'Ver en Instagram' check (btrim(noticias_boton) <> '' and length(noticias_boton) <= 40),
  add column noticias_enlace text check (noticias_enlace ~ '^https://www\.instagram\.com/[^\s]+$');

alter table public.noticias enable row level security;
revoke all on public.noticias from anon, authenticated;
grant select on public.noticias to authenticated;
grant select, insert, update, delete on public.noticias to service_role;
create policy "publicadas o las administro" on public.noticias for select to authenticated
  using ((publicada and (select public.es_miembro())) or (select public.puedo('noticias')));

create function public.guardar_noticia(p_admin uuid, p_noticia uuid, p_datos jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.noticias; n public.noticias; v_id uuid := p_noticia;
begin
  perform public.exigir_permiso(p_admin, 'noticias');
  if p_noticia is not null then
    select * into v from public.noticias where id = p_noticia for update;
    if not found then raise exception 'noticia_inexistente'; end if;
  end if;
  n.titulo := btrim(p_datos ->> 'titulo'); n.texto := btrim(p_datos ->> 'texto'); n.instagram := nullif(p_datos ->> 'instagram', '');
  n.publicada := coalesce((p_datos ->> 'publicada')::boolean, false);
  n.fecha_publicacion := coalesce(v.fecha_publicacion, case when n.publicada then now() end);
  if p_noticia is null then
    insert into public.noticias (titulo, texto, instagram, publicada, fecha_publicacion)
    values (n.titulo, n.texto, n.instagram, n.publicada, n.fecha_publicacion) returning id into v_id;
    perform public.anotar('noticia_alta', n.titulo, null, null, jsonb_build_object('publicada', n.publicada));
    return v_id;
  end if;
  update public.noticias set titulo = n.titulo, texto = n.texto, instagram = n.instagram, publicada = n.publicada, fecha_publicacion = n.fecha_publicacion where id = v_id;
  if (v.titulo, v.texto, v.instagram, v.publicada) is distinct from (n.titulo, n.texto, n.instagram, n.publicada) then
    perform public.anotar('noticia', n.titulo, null,
      jsonb_strip_nulls(jsonb_build_object('titulo', case when v.titulo <> n.titulo then v.titulo end, 'texto', case when v.texto <> n.texto then v.texto end,
        'publicada', case when v.publicada <> n.publicada then v.publicada end)),
      jsonb_strip_nulls(jsonb_build_object('titulo', case when v.titulo <> n.titulo then n.titulo end, 'texto', case when v.texto <> n.texto then n.texto end,
        'publicada', case when v.publicada <> n.publicada then n.publicada end,
        'instagram', case when v.instagram is distinct from n.instagram then coalesce(n.instagram, 'sin enlace') end)));
  end if;
  return v_id;
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

create function public.quitar_noticia(p_admin uuid, p_noticia uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.noticias;
begin
  perform public.exigir_permiso(p_admin, 'noticias');
  delete from public.noticias where id = p_noticia returning * into v;
  if not found then raise exception 'noticia_inexistente'; end if;
  perform public.anotar('noticia_baja', v.titulo, null, jsonb_build_object('texto', v.texto), null);
end $$;

create function public.guardar_boton_noticias(p_admin uuid, p_boton text, p_enlace text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.configuracion;
begin
  perform public.exigir_permiso(p_admin, 'noticias');
  select * into v from public.configuracion for update;
  update public.configuracion set noticias_boton = btrim(p_boton), noticias_enlace = nullif(p_enlace, '');
  perform public.anotar('noticias_boton', '', null, jsonb_build_object('noticias_boton', v.noticias_boton, 'noticias_enlace', v.noticias_enlace),
    jsonb_build_object('noticias_boton', btrim(p_boton), 'noticias_enlace', nullif(p_enlace, '')));
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

revoke execute on function public.guardar_noticia(uuid, uuid, jsonb), public.quitar_noticia(uuid, uuid), public.guardar_boton_noticias(uuid, text, text) from public, anon, authenticated;
grant execute on function public.guardar_noticia(uuid, uuid, jsonb), public.quitar_noticia(uuid, uuid), public.guardar_boton_noticias(uuid, text, text) to service_role;
