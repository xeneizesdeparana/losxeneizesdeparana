-- =====================================================================
-- Foto de perfil (la misma que usará el carnet)
-- =====================================================================
-- Las fotos van a un espacio privado, en una carpeta por usuario. Cada persona ve y
-- cambia la suya; la administración ve todas, y las cambia quien tiene "fichas".
-- La ficha guarda la ruta, y la base verifica que el archivo exista y sea propio.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 1048576, array['image/jpeg']) on conflict (id) do nothing;

create policy "fotos: ver" on storage.objects for select to authenticated using (
  bucket_id = 'fotos' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.es_administrador())));
create policy "fotos: subir" on storage.objects for insert to authenticated with check (
  bucket_id = 'fotos' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.puedo('fichas'))));
create policy "fotos: borrar" on storage.objects for delete to authenticated using (
  bucket_id = 'fotos' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.puedo('fichas'))));

alter table public.afiliados add column foto text;
drop trigger anotar on public.afiliados;
create trigger anotar after insert or update on public.afiliados for each row execute function
  public.anotar_cambio('nombre,apellido,email,numero_afiliado,categoria_id,categoria_proxima_id,dia_vencimiento,fecha_alta,estado,foto');

create or replace function public.validar_foto(p_user uuid, p_ruta text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_ruta is not null and (split_part(p_ruta, '/', 1) <> p_user::text
      or not exists (select 1 from storage.objects where bucket_id = 'fotos' and name = p_ruta)) then
    raise exception 'foto_invalida';
  end if;
end $$;

create or replace function public.cambiar_foto(p_user uuid, p_ruta text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.fijar_actor(p_user, 'afiliado');
  perform public.validar_foto(p_user, p_ruta);
  update public.afiliados set foto = p_ruta where user_id = p_user;
  if not found then raise exception 'afiliado_no_vinculado'; end if;
end $$;

create or replace function public.actualizar_afiliado(p_admin uuid, p_afiliado uuid, p_datos jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.afiliados; v_n public.afiliados; v_hoy date := public.hoy_argentina();
begin
  if p_datos ? 'dia_vencimiento' then perform public.exigir_permiso(p_admin, 'vencimientos'); end if;
  if p_datos - 'dia_vencimiento' <> '{}' or p_datos = '{}' then perform public.exigir_permiso(p_admin, 'fichas'); end if;
  select * into v from public.afiliados where id = p_afiliado for update;
  if not found then raise exception 'afiliado_inexistente'; end if;
  v_n := jsonb_populate_record(v, p_datos - array['id','user_id','cuotas_desde','categoria_proxima_id','categoria_proxima_desde']);
  if btrim(v_n.nombre) = '' or btrim(v_n.apellido) = '' then raise exception 'nombre_invalido'; end if;
  if v_n.estado not in ('activo','suspendido','baja') then raise exception 'estado_invalido'; end if;
  if v_n.foto is distinct from v.foto then perform public.validar_foto(v.user_id, v_n.foto); end if;
  if v_n.fecha_alta > v_hoy then raise exception 'fecha_invalida'; end if;
  if v_n.categoria_id <> v.categoria_id then
    if not exists (select 1 from public.categorias where id = v_n.categoria_id and activa) then raise exception 'categoria_invalida'; end if;
    -- La decisión de la administración reemplaza un cambio que estuviera programado.
    v_n.categoria_proxima_id := null; v_n.categoria_proxima_desde := null;
  end if;
  update public.afiliados set nombre = left(btrim(v_n.nombre), 80), apellido = left(btrim(v_n.apellido), 80), email = lower(btrim(v_n.email)),
    numero_afiliado = v_n.numero_afiliado, foto = v_n.foto, fecha_alta = v_n.fecha_alta, categoria_id = v_n.categoria_id, estado = v_n.estado,
    dia_vencimiento = v_n.dia_vencimiento, categoria_proxima_id = v_n.categoria_proxima_id, categoria_proxima_desde = v_n.categoria_proxima_desde
   where id = p_afiliado;
  if v_n.dia_vencimiento is distinct from v.dia_vencimiento then
    -- La cuota que todavía no venció se corre a la fecha nueva, si esa fecha no pasó.
    update public.cuotas set fecha_vencimiento = make_date(periodo_anio, periodo_mes, public.dia_vencimiento_de(p_afiliado))
     where afiliado_id = p_afiliado and estado = 'pendiente' and fecha_vencimiento >= v_hoy
       and make_date(periodo_anio, periodo_mes, public.dia_vencimiento_de(p_afiliado)) >= v_hoy;
  end if;
  return (select identificador_mercado_pago from public.suscripciones
           where afiliado_id = p_afiliado and estado in ('pendiente','activa','pausada'));
exception
  when unique_violation then raise exception 'numero_ocupado';
  when check_violation then raise exception 'datos_invalidos';
end $$;

revoke execute on function public.validar_foto(uuid, text), public.cambiar_foto(uuid, text) from public, anon, authenticated;
grant execute on function public.validar_foto(uuid, text), public.cambiar_foto(uuid, text) to service_role;
