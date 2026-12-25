-- Quien recibe el enlace de una publicación la lee sin tener cuenta. Es una función y
-- no un permiso sobre la tabla: así se llega solo con el enlace, sin poder listar el resto.
create function public.publicacion(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'noticia', (select jsonb_build_object('id', n.id, 'titulo', n.titulo, 'texto', n.texto, 'instagram', n.instagram,
        'publicada', n.publicada, 'donar', n.donar, 'fecha_publicacion', n.fecha_publicacion)
      from public.noticias n where n.id = p_id and n.publicada),
    'ajustes', (select jsonb_build_object('noticias_boton', c.noticias_boton, 'noticias_enlace', c.noticias_enlace) from public.configuracion c))
$$;
revoke execute on function public.publicacion(uuid) from public;
grant execute on function public.publicacion(uuid) to anon, authenticated, service_role;
