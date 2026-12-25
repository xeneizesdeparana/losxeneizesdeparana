-- =====================================================================
-- Beneficios por categoría y carrusel de fotos de Inicio
-- =====================================================================

alter table public.administradores drop constraint permisos_check;
alter table public.administradores add constraint permisos_check check (permisos <@ array[
  'pagos','vencimientos','cuotas','importes','categorias','fichas','solicitudes','reglas','cambios','mercado_pago','sorteos',
  'noticias',   -- publicar en la sección Social y cambiar el carrusel
  'beneficios'  -- publicar los descuentos de cada categoría
]::text[]);

-- Logos y fotos de difusión. A diferencia de "fotos", este espacio es público: nunca
-- guardar acá algo de una persona. La primera carpeta dice qué permiso hace falta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('publicas', 'publicas', true, 2097152, array['image/webp']) on conflict (id) do nothing;

create policy "publicas: ver" on storage.objects for select to authenticated using (
  bucket_id = 'publicas' and (((storage.foldername(name))[1] = 'beneficios' and (select public.puedo('beneficios')))
    or ((storage.foldername(name))[1] = 'carrusel' and (select public.puedo('noticias')))));
create policy "publicas: subir" on storage.objects for insert to authenticated with check (
  bucket_id = 'publicas' and (((storage.foldername(name))[1] = 'beneficios' and (select public.puedo('beneficios')))
    or ((storage.foldername(name))[1] = 'carrusel' and (select public.puedo('noticias')))));
create policy "publicas: borrar" on storage.objects for delete to authenticated using (
  bucket_id = 'publicas' and (((storage.foldername(name))[1] = 'beneficios' and (select public.puedo('beneficios')))
    or ((storage.foldername(name))[1] = 'carrusel' and (select public.puedo('noticias')))));

create function public.validar_imagen(p_carpeta text, p_ruta text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_ruta is not null and (split_part(p_ruta, '/', 1) <> p_carpeta
      or not exists (select 1 from storage.objects where bucket_id = 'publicas' and name = p_ruta)) then
    raise exception 'foto_invalida';
  end if;
end $$;

-- ---------------------------------------------------------------- Beneficios
-- "negocios" es una lista de { logo, nombre, descuento, direccion }.
create table public.beneficios (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (btrim(titulo) <> '' and length(titulo) <= 120),
  detalle text not null default '' check (length(detalle) <= 2000),
  -- null: para todas. Una lista nunca queda vacía, para que no se confunda con "todas".
  categorias uuid[] check (categorias is null or cardinality(categorias) > 0),
  negocios jsonb not null default '[]' check (jsonb_typeof(negocios) = 'array'),
  publicado boolean not null default false,
  fecha_creacion timestamptz not null default now()
);
alter table public.beneficios enable row level security;
revoke all on public.beneficios from anon, authenticated;
grant select on public.beneficios to authenticated;
grant select, insert, update, delete on public.beneficios to service_role;
create policy "los de mi categoría o los administro" on public.beneficios for select to authenticated using (
  (select public.puedo('beneficios')) or (publicado and exists (select 1 from public.afiliados a
    where a.user_id = (select auth.uid()) and a.estado <> 'baja' and (categorias is null or a.categoria_id = any(categorias)))));

-- Lo que se anota en el historial.
create function public.resumen_beneficio(b public.beneficios)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('titulo', b.titulo, 'detalle', b.detalle, 'publicada', b.publicado,
    'para', case when b.categorias is null then '["todas las categorías"]'::jsonb
      else (select coalesce(jsonb_agg(c.nombre order by c.nombre), '[]') from public.categorias c where c.id = any(b.categorias)) end,
    'negocios', (select coalesce(jsonb_agg(concat_ws(', ', n ->> 'nombre', nullif(n ->> 'descuento', ''), nullif(n ->> 'direccion', '')) order by o), '[]')
      from jsonb_array_elements(b.negocios) with ordinality x(n, o)))
$$;

create function public.guardar_beneficio(p_admin uuid, p_beneficio uuid, p_datos jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.beneficios; n public.beneficios; g jsonb; v_antes jsonb; v_despues jsonb;
begin
  perform public.exigir_permiso(p_admin, 'beneficios');
  if p_beneficio is not null then
    select * into v from public.beneficios where id = p_beneficio for update;
    if not found then raise exception 'beneficio_inexistente'; end if;
  end if;
  n.titulo := btrim(p_datos ->> 'titulo'); n.detalle := coalesce(btrim(p_datos ->> 'detalle'), '');
  n.publicado := coalesce((p_datos ->> 'publicado')::boolean, false);
  if jsonb_typeof(p_datos -> 'categorias') = 'array' then
    select array_agg(distinct c.id) into n.categorias from public.categorias c
      join jsonb_array_elements_text(p_datos -> 'categorias') x on x = c.id::text;
    if n.categorias is null then raise exception 'beneficio_sin_categoria'; end if;
  end if;
  n.negocios := '[]';
  for g in select * from jsonb_array_elements(p_datos -> 'negocios') loop
    if coalesce(btrim(g ->> 'nombre'), '') = '' or length(g ->> 'nombre') > 80 or length(g ->> 'descuento') > 30 or length(g ->> 'direccion') > 160 then
      raise exception 'datos_invalidos';
    end if;
    perform public.validar_imagen('beneficios', g ->> 'logo');
    n.negocios := n.negocios || jsonb_build_object('logo', g ->> 'logo', 'nombre', btrim(g ->> 'nombre'),
      'descuento', coalesce(btrim(g ->> 'descuento'), ''), 'direccion', coalesce(btrim(g ->> 'direccion'), ''));
  end loop;
  if p_beneficio is null then
    insert into public.beneficios (titulo, detalle, categorias, negocios, publicado)
    values (n.titulo, n.detalle, n.categorias, n.negocios, n.publicado) returning * into n;
    perform public.anotar('beneficio_alta', n.titulo, null, null, public.resumen_beneficio(n) - array['titulo', 'detalle']);
    return n.id;
  end if;
  update public.beneficios set titulo = n.titulo, detalle = n.detalle, categorias = n.categorias, negocios = n.negocios, publicado = n.publicado
   where id = p_beneficio returning * into n;
  select jsonb_object_agg(a.key, a.value), jsonb_object_agg(d.key, d.value) into v_antes, v_despues
    from jsonb_each(public.resumen_beneficio(v)) a join jsonb_each(public.resumen_beneficio(n)) d on d.key = a.key and d.value <> a.value;
  if v_despues is not null then perform public.anotar('beneficio', n.titulo, null, v_antes, v_despues); end if;
  return n.id;
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

create function public.quitar_beneficio(p_admin uuid, p_beneficio uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.beneficios;
begin
  perform public.exigir_permiso(p_admin, 'beneficios');
  delete from public.beneficios where id = p_beneficio returning * into v;
  if not found then raise exception 'beneficio_inexistente'; end if;
  perform public.anotar('beneficio_baja', v.titulo, null, public.resumen_beneficio(v) - array['titulo', 'publicada'], null);
end $$;

-- ------------------------------------------------------------------ Carrusel
-- Lista ordenada de { foto, texto }. "provisoria-N" son dibujos que vienen con la app,
-- para que se vea armado hasta que se carguen las fotos.
alter table public.configuracion add column carrusel jsonb not null default '[
  {"foto": "provisoria-1", "texto": "La tribuna llena"}, {"foto": "provisoria-2", "texto": "Un micro de viaje a la cancha"},
  {"foto": "provisoria-3", "texto": "Banderas al viento"}, {"foto": "provisoria-4", "texto": "Una pelota en el césped"},
  {"foto": "provisoria-5", "texto": "El bombo de la peña"}, {"foto": "provisoria-6", "texto": "El asado de los domingos"}]'
  check (jsonb_typeof(carrusel) = 'array');

create function public.guardar_carrusel(p_admin uuid, p_datos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v jsonb; f jsonb; n jsonb := '[]';
begin
  perform public.exigir_permiso(p_admin, 'noticias');
  for f in select * from jsonb_array_elements(p_datos -> 'fotos') loop
    if f ->> 'foto' is null or length(f ->> 'texto') > 120 then raise exception 'datos_invalidos'; end if;
    if f ->> 'foto' !~ '^provisoria-[1-6]$' then perform public.validar_imagen('carrusel', f ->> 'foto'); end if;
    n := n || jsonb_build_object('foto', f ->> 'foto', 'texto', coalesce(btrim(f ->> 'texto'), ''));
  end loop;
  select carrusel into v from public.configuracion where id for update;
  if v = n then return; end if;
  update public.configuracion set carrusel = n where id;
  perform public.anotar('carrusel', '', null, jsonb_build_object('fotos', jsonb_array_length(v)), jsonb_build_object('fotos', jsonb_array_length(n)));
end $$;

revoke execute on function public.validar_imagen(text, text), public.resumen_beneficio(public.beneficios), public.guardar_beneficio(uuid, uuid, jsonb),
  public.quitar_beneficio(uuid, uuid), public.guardar_carrusel(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.validar_imagen(text, text), public.resumen_beneficio(public.beneficios), public.guardar_beneficio(uuid, uuid, jsonb),
  public.quitar_beneficio(uuid, uuid), public.guardar_carrusel(uuid, jsonb) to service_role;
