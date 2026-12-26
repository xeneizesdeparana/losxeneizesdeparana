-- Un pago rechazado que se puede reintentar deja la cuota impaga, no "en proceso".
create or replace function public.aplicar_orden(
  p_orden text, p_referencia text, p_estado text, p_detalle text,
  p_total numeric, p_pagado numeric, p_moneda text, p_pago_id text, p_actualizado timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.pagos; v_nuevo text; v_af uuid;
begin
  select afiliado_id into v_af from public.pagos
   where modalidad = 'manual' and referencia_externa = p_referencia;
  if not found then return 'ajena'; end if;
  perform 1 from public.afiliados where id = v_af for update;
  select * into v from public.pagos where modalidad = 'manual' and referencia_externa = p_referencia for update;

  if v.identificador_operacion is not null and v.identificador_operacion <> p_orden then
    perform public.registrar_incidencia('orden_no_coincide', p_orden, v.id, null,
      jsonb_build_object('esperada', v.identificador_operacion));
    return 'orden_no_coincide';
  end if;
  -- Notificación vieja que llegó tarde.
  if v.actualizado_proveedor is not null and p_actualizado < v.actualizado_proveedor then return 'desactualizada'; end if;

  v_nuevo := case
    when p_estado = 'processed' and p_detalle = 'charged_back' then 'contracargo'
    when p_estado = 'processed' then 'aprobado'
    -- Rechazado, pero el mismo checkout permite reintentar: no hay plata en camino.
    when p_estado = 'action_required' and p_detalle = 'waiting_retry' then 'creado'
    when p_estado in ('processing','action_required') then 'en_proceso'
    when p_estado = 'failed' then 'rechazado'
    when p_estado in ('canceled','expired') then 'cancelado'
    when p_estado = 'refunded' then 'reintegrado'
    when p_estado = 'charged_back' then 'contracargo'
    when p_estado = 'created' then 'creado'
  end;
  if v_nuevo is null then
    perform public.registrar_incidencia('estado_desconocido', p_orden, v.id, null,
      jsonb_build_object('estado', p_estado, 'detalle', p_detalle));
    return 'estado_desconocido';
  end if;

  if v_nuevo = 'aprobado' and v.estado <> 'aprobado' then
    if p_moneda is distinct from 'ARS' or p_total is distinct from v.importe or coalesce(p_pagado, 0) < v.importe then
      v_nuevo := 'observado';
      perform public.registrar_incidencia('importe_no_coincide', p_orden, v.id, null,
        jsonb_build_object('esperado', v.importe, 'total', p_total, 'pagado', p_pagado, 'moneda', p_moneda));
    elsif exists (select 1 from public.pagos where cuota_id = v.cuota_id and estado = 'aprobado' and id <> v.id) then
      v_nuevo := 'duplicado';
      perform public.registrar_incidencia('pago_duplicado', p_orden, v.id, null, jsonb_build_object('importe', p_total));
    end if;
  end if;
  if p_detalle = 'partially_refunded' then
    perform public.registrar_incidencia('reintegro_parcial', p_orden, v.id, null, '{}');
  end if;

  update public.pagos set identificador_operacion = p_orden, identificador_pago = coalesce(p_pago_id, identificador_pago),
    estado = v_nuevo, estado_detalle = p_detalle, actualizado_proveedor = p_actualizado,
    fecha_confirmacion = case when v_nuevo in ('aprobado','duplicado','observado')
                              then coalesce(fecha_confirmacion, p_actualizado, now()) else fecha_confirmacion end
  where id = v.id;
  perform public.recalcular_cuota(v.cuota_id);
  return v_nuevo;
end $$;

create or replace function public.aplicar_donacion(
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
    -- Rechazado, pero el mismo checkout permite reintentar: no hay plata en camino.
    when p_estado = 'action_required' and p_detalle = 'waiting_retry' then 'creado'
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

create or replace function public.donacion_de_usuario(p_user uuid, p_donacion uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('donacion_id', d.id, 'orden_id', d.identificador_operacion, 'estado', d.estado, 'detalle', d.estado_detalle, 'importe', d.importe, 'noticia', d.noticia)
    from public.donaciones d join public.afiliados a on a.id = d.afiliado_id
   where d.id = p_donacion and a.user_id = p_user
$$;

-- Corrige los que ya quedaron mal.
update public.donaciones set estado = 'creado' where estado = 'en_proceso' and estado_detalle = 'waiting_retry';
do $$ declare v uuid; begin
  for v in update public.pagos set estado = 'creado' where estado = 'en_proceso' and estado_detalle = 'waiting_retry' and modalidad = 'manual' returning cuota_id loop
    perform public.recalcular_cuota(v);
  end loop;
end $$;
