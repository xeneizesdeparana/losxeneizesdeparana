-- =====================================================================
-- Donaciones desde las noticias
-- =====================================================================
-- Van en su propia tabla: una donación nunca paga ni modifica una cuota. El importe lo
-- elige la persona, pero que esté pagada lo decide solo lo que informe Mercado Pago.

alter table public.noticias add column donar boolean not null default false;

create table public.donaciones (
  id uuid primary key default gen_random_uuid(),
  -- El dinero queda registrado aunque después se elimine la noticia o la ficha.
  noticia_id uuid references public.noticias(id) on delete set null,
  afiliado_id uuid references public.afiliados(id) on delete set null,
  noticia text not null,
  nombre text not null,
  apellido text not null,
  numero_afiliado int not null,
  importe numeric(12,2) not null check (importe > 0),
  estado text not null default 'creado' check (estado in
    ('creado','en_proceso','aprobado','rechazado','cancelado','reintegrado','contracargo','observado')),
  estado_detalle text,
  referencia_externa text not null unique,
  identificador_operacion text unique,
  identificador_pago text,
  url_checkout text,
  vence_en timestamptz,
  fecha_creacion timestamptz not null default now(),
  fecha_confirmacion timestamptz,
  actualizado_proveedor timestamptz
);
create index donaciones_afiliado_idx on public.donaciones(afiliado_id, fecha_creacion desc);
create index donaciones_noticia_idx on public.donaciones(noticia_id);
create index donaciones_fecha_idx on public.donaciones(fecha_creacion desc);

alter table public.donaciones enable row level security;
revoke all on public.donaciones from anon, authenticated;
grant select on public.donaciones to authenticated;
grant select, insert, update, delete on public.donaciones to service_role;
create policy "las mias o administro pagos" on public.donaciones for select to authenticated
  using (afiliado_id = (select public.mi_afiliado_id()) or (select public.puedo('pagos')));

-- El botón se muestra solo si hay una cuenta que pueda cobrar.
create function public.se_puede_donar()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_miembro() and exists (select 1 from public.conexion_mp where not caida and vence > now())
$$;

create function public.preparar_donacion(p_user uuid, p_noticia uuid, p_importe numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_af public.afiliados; v_no public.noticias; v public.donaciones;
begin
  select * into v_af from public.afiliados where user_id = p_user and estado <> 'baja' for update;
  if not found then raise exception 'afiliado_no_vinculado'; end if;
  select * into v_no from public.noticias where id = p_noticia and publicada and donar;
  if not found then raise exception 'donacion_no_disponible'; end if;
  -- Volver a tocar el botón con el mismo importe abre el mismo checkout.
  select * into v from public.donaciones where afiliado_id = v_af.id and noticia_id = v_no.id and importe = p_importe
     and estado = 'creado' and url_checkout is not null and vence_en > now() + interval '5 minutes'
   order by fecha_creacion desc limit 1;
  if found then return jsonb_build_object('accion', 'reutilizar', 'donacion_id', v.id, 'url', v.url_checkout); end if;
  if (select count(*) from public.donaciones where afiliado_id = v_af.id and fecha_creacion > now() - interval '1 hour') >= 20 then
    raise exception 'operacion_en_curso';
  end if;
  insert into public.donaciones (noticia_id, afiliado_id, noticia, nombre, apellido, numero_afiliado, importe, referencia_externa)
  values (v_no.id, v_af.id, v_no.titulo, v_af.nombre, v_af.apellido, v_af.numero_afiliado, p_importe, public.nueva_referencia('donacion'))
  returning * into v;
  return jsonb_build_object('accion', 'crear', 'donacion_id', v.id, 'referencia', v.referencia_externa, 'importe', v.importe, 'email', v_af.email);
end $$;

create function public.registrar_orden_donacion(p_donacion uuid, p_orden text, p_url text, p_minutos int)
returns void language sql security definer set search_path = '' as $$
  update public.donaciones set identificador_operacion = p_orden, url_checkout = p_url, vence_en = now() + make_interval(mins => p_minutos)
   where id = p_donacion and (identificador_operacion is null or identificador_operacion = p_orden)
$$;
create function public.descartar_donacion(p_donacion uuid, p_detalle text)
returns void language sql security definer set search_path = '' as $$
  update public.donaciones set estado = 'cancelado', estado_detalle = left(p_detalle, 200)
   where id = p_donacion and identificador_operacion is null and estado = 'creado'
$$;

-- Mismos estados y mismas comprobaciones que aplicar_orden, sin cuotas de por medio.
create function public.aplicar_donacion(
  p_orden text, p_referencia text, p_estado text, p_detalle text,
  p_total numeric, p_pagado numeric, p_moneda text, p_pago_id text, p_actualizado timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.donaciones; v_nuevo text;
begin
  select * into v from public.donaciones where referencia_externa = p_referencia for update;
  if not found then return 'ajena'; end if;
  if v.identificador_operacion is not null and v.identificador_operacion <> p_orden then
    perform public.registrar_incidencia('orden_no_coincide', p_orden, null, null, jsonb_build_object('donacion', v.id, 'esperada', v.identificador_operacion));
    return 'orden_no_coincide';
  end if;
  if v.actualizado_proveedor is not null and p_actualizado < v.actualizado_proveedor then return 'desactualizada'; end if;
  v_nuevo := case
    when p_estado = 'processed' and p_detalle = 'charged_back' then 'contracargo'
    when p_estado = 'processed' then 'aprobado'
    when p_estado in ('processing','action_required') then 'en_proceso'
    when p_estado = 'failed' then 'rechazado'
    when p_estado in ('canceled','expired') then 'cancelado'
    when p_estado = 'refunded' then 'reintegrado'
    when p_estado = 'charged_back' then 'contracargo'
    when p_estado = 'created' then 'creado'
  end;
  if v_nuevo is null then
    perform public.registrar_incidencia('estado_desconocido', p_orden, null, null, jsonb_build_object('donacion', v.id, 'estado', p_estado, 'detalle', p_detalle));
    return 'estado_desconocido';
  end if;
  if v_nuevo = 'aprobado' and v.estado <> 'aprobado'
     and (p_moneda is distinct from 'ARS' or p_total is distinct from v.importe or coalesce(p_pagado, 0) < v.importe) then
    v_nuevo := 'observado';
    perform public.registrar_incidencia('importe_no_coincide', p_orden, null, null,
      jsonb_build_object('donacion', v.id, 'esperado', v.importe, 'total', p_total, 'pagado', p_pagado, 'moneda', p_moneda));
  end if;
  if p_detalle = 'partially_refunded' then
    perform public.registrar_incidencia('reintegro_parcial', p_orden, null, null, jsonb_build_object('donacion', v.id));
  end if;
  update public.donaciones set identificador_operacion = p_orden, identificador_pago = coalesce(p_pago_id, identificador_pago),
    estado = v_nuevo, estado_detalle = p_detalle, actualizado_proveedor = p_actualizado,
    fecha_confirmacion = case when v_nuevo in ('aprobado','observado') then coalesce(fecha_confirmacion, p_actualizado, now()) else fecha_confirmacion end
   where id = v.id;
  return v_nuevo;
end $$;

create function public.donacion_de_usuario(p_user uuid, p_donacion uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('donacion_id', d.id, 'orden_id', d.identificador_operacion, 'estado', d.estado, 'importe', d.importe, 'noticia', d.noticia)
    from public.donaciones d join public.afiliados a on a.id = d.afiliado_id
   where d.id = p_donacion and a.user_id = p_user
$$;

-- Totales confirmados por noticia, para el panel.
create function public.resumen_donaciones()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.puedo('pagos') then raise exception 'no_autorizado'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.ultima desc), '[]') from (
    select noticia_id, (array_agg(noticia order by fecha_creacion desc))[1] as noticia, sum(importe) as total, count(*) as cantidad, max(fecha_confirmacion) as ultima
      from public.donaciones where estado = 'aprobado' group by noticia_id, case when noticia_id is null then noticia end) x);
end $$;

-- ------------------------------------------- Lo que ya existía, con donaciones
-- La tarea diaria también repara avisos perdidos de donaciones.
create or replace function public.pendientes_de_conciliar()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ordenes', (select coalesce(jsonb_agg(identificador_operacion), '[]') from (
        select identificador_operacion from (
          select identificador_operacion, fecha_creacion from public.pagos
           where modalidad = 'manual' and estado in ('creado','en_proceso') and identificador_operacion is not null
          union all
          select identificador_operacion, fecha_creacion from public.donaciones
           where estado in ('creado','en_proceso') and identificador_operacion is not null) t
         order by fecha_creacion limit 200) o),
    'suscripciones', (select coalesce(jsonb_agg(identificador_mercado_pago), '[]')
        from public.suscripciones where estado in ('pendiente','activa','pausada')
         and identificador_mercado_pago is not null))
$$;

create or replace function public.hay_cobros_abiertos_mp()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.suscripciones where estado in ('pendiente','activa','pausada'))
      or exists (select 1 from public.pagos where proveedor = 'mercado_pago' and modalidad in ('manual','suscripcion')
        and (estado = 'en_proceso' or (estado = 'creado' and coalesce(vence_en, fecha_creacion + interval '2 minutes') > now())))
      or exists (select 1 from public.donaciones
        where estado = 'en_proceso' or (estado = 'creado' and coalesce(vence_en, fecha_creacion + interval '2 minutes') > now()))
$$;

create or replace function public.guardar_noticia(p_admin uuid, p_noticia uuid, p_datos jsonb)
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
  n.donar := coalesce((p_datos ->> 'donar')::boolean, false);
  n.fecha_publicacion := coalesce(v.fecha_publicacion, case when n.publicada then now() end);
  if p_noticia is null then
    insert into public.noticias (titulo, texto, instagram, publicada, donar, fecha_publicacion)
    values (n.titulo, n.texto, n.instagram, n.publicada, n.donar, n.fecha_publicacion) returning id into v_id;
    perform public.anotar('noticia_alta', n.titulo, null, null, jsonb_build_object('publicada', n.publicada, 'donar', n.donar));
    return v_id;
  end if;
  update public.noticias set titulo = n.titulo, texto = n.texto, instagram = n.instagram, publicada = n.publicada, donar = n.donar,
    fecha_publicacion = n.fecha_publicacion where id = v_id;
  if (v.titulo, v.texto, v.instagram, v.publicada, v.donar) is distinct from (n.titulo, n.texto, n.instagram, n.publicada, n.donar) then
    perform public.anotar('noticia', n.titulo, null,
      jsonb_strip_nulls(jsonb_build_object('titulo', case when v.titulo <> n.titulo then v.titulo end, 'texto', case when v.texto <> n.texto then v.texto end,
        'publicada', case when v.publicada <> n.publicada then v.publicada end, 'donar', case when v.donar <> n.donar then v.donar end)),
      jsonb_strip_nulls(jsonb_build_object('titulo', case when v.titulo <> n.titulo then n.titulo end, 'texto', case when v.texto <> n.texto then n.texto end,
        'publicada', case when v.publicada <> n.publicada then n.publicada end, 'donar', case when v.donar <> n.donar then n.donar end,
        'instagram', case when v.instagram is distinct from n.instagram then coalesce(n.instagram, 'sin enlace') end)));
  end if;
  return v_id;
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.mi_afiliado_id(), public.es_administrador(), public.hoy_argentina(), public.seguimiento(int), public.puedo(text),
  public.es_miembro(), public.participantes_sorteo(), public.se_puede_donar(), public.resumen_donaciones() to authenticated;
grant execute on all functions in schema public to service_role;
