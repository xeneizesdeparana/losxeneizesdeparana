-- Supabase rechaza los update y delete sin where cuando llegan por la API (safeupdate),
-- también dentro de una función. Estas cuatro tablas de una sola fila no lo tenían.

create or replace function public.desconectar_mp(p_admin uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.conexion_mp;
begin
  perform public.exigir_gestion_mp(p_admin);
  if public.hay_cobros_abiertos_mp() then raise exception 'cobros_abiertos'; end if;
  delete from public.conexion_mp where unica returning * into v;
  if v.cuenta is null then return; end if;
  perform public.anotar('mercado_pago_desconectado', '', null, null,
    jsonb_build_object('cuenta_mp', concat_ws(', ', nullif(v.nombre, ''), v.cuenta)));
end $$;

create or replace function public.guardar_sorteo_automatico(p_admin uuid, p_datos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.sorteo_automatico; n public.sorteo_automatico;
begin
  perform public.exigir_permiso(p_admin, 'sorteos');
  select * into v from public.sorteo_automatico for update;
  n := jsonb_populate_record(v, p_datos - array['id','proximo']);
  if n.activo or n.grupos <> '[]' then n.grupos := public.grupos_validos(n.grupos); end if;
  update public.sorteo_automatico set activo = n.activo, nombre = btrim(n.nombre), detalle = btrim(n.detalle), dia = n.dia, hora = n.hora,
    publicar = n.publicar, grupos = n.grupos, proximo = case when n.activo then public.proximo_sorteo(n.dia, n.hora, now()) end
  where id;
  perform public.anotar('sorteo_automatico', '', null,
    jsonb_build_object('activo', v.activo, 'dia', v.dia, 'hora', v.hora, 'publicar', v.publicar),
    jsonb_build_object('activo', n.activo, 'dia', n.dia, 'hora', n.hora, 'publicar', n.publicar));
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

create or replace function public.ejecutar_sorteo_automatico()
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.sorteo_automatico; v_id uuid; v_nombre text;
begin
  select * into v from public.sorteo_automatico where activo and proximo <= now() for update skip locked;
  if not found then return null; end if;
  update public.sorteo_automatico set proximo = public.proximo_sorteo(v.dia, v.hora, now()) where id;
  v_nombre := replace(v.nombre, '{mes}', (array['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'])
    [extract(month from v.proximo at time zone 'America/Argentina/Buenos_Aires')::int]);
  insert into public.sorteos (nombre, detalle, grupos, automatico) values (v_nombre, v.detalle, v.grupos, true) returning id into v_id;
  if public.realizar_sorteo(v_id) = 0 then
    -- Queda sin sortear en el panel para que alguien lo revise.
    perform public.anotar('sorteo_sin_participantes', v_nombre, null, null, null);
  elsif v.publicar then
    update public.sorteos set estado = 'publicado', fecha_publicacion = now() where id = v_id;
    perform public.anotar('sorteo_publicado', v_nombre, null, null, null);
  end if;
  return v_id;
end $$;

create or replace function public.guardar_boton_noticias(p_admin uuid, p_boton text, p_enlace text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.configuracion;
begin
  perform public.exigir_permiso(p_admin, 'noticias');
  select * into v from public.configuracion for update;
  update public.configuracion set noticias_boton = btrim(p_boton), noticias_enlace = nullif(p_enlace, '') where id;
  perform public.anotar('noticias_boton', '', null, jsonb_build_object('noticias_boton', v.noticias_boton, 'noticias_enlace', v.noticias_enlace),
    jsonb_build_object('noticias_boton', btrim(p_boton), 'noticias_enlace', nullif(p_enlace, '')));
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;
