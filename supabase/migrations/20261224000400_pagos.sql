-- =====================================================================
-- Etapas 3, 4 y 5 · Lógica de pagos
-- =====================================================================
-- Las Edge Functions hablan con Mercado Pago; estas funciones deciden qué
-- significa la respuesta. Cada una corre en una sola transacción y toma un
-- bloqueo sobre el afiliado, así dos notificaciones simultáneas se ordenan.
-- Los errores de negocio usan el código P0001 y un mensaje corto y estable.

create or replace function public.registrar_incidencia(
  p_tipo text, p_recurso text, p_pago uuid, p_suscripcion uuid, p_detalle jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.incidencias (tipo, recurso_id, pago_id, suscripcion_id, detalle)
  values (p_tipo, p_recurso, p_pago, p_suscripcion, p_detalle)
  on conflict (tipo, recurso_id) where not resuelta do nothing
$$;

-- ---------------------------------------------------------------- Pago manual
create or replace function public.preparar_pago_manual(p_user uuid, p_cuota uuid, p_reiniciar boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_af public.afiliados; v_cu public.cuotas; v_pa public.pagos;
begin
  select * into v_af from public.afiliados where user_id = p_user for update;
  if not found then raise exception 'afiliado_no_vinculado'; end if;
  select * into v_cu from public.cuotas where id = p_cuota and afiliado_id = v_af.id;
  if not found then raise exception 'cuota_inexistente'; end if;
  if v_cu.estado = 'pagada' then raise exception 'cuota_pagada'; end if;
  if exists (select 1 from public.pagos where cuota_id = v_cu.id
              and modalidad = 'suscripcion' and estado = 'en_proceso') then
    raise exception 'debito_en_curso';
  end if;

  select * into v_pa from public.pagos
   where cuota_id = v_cu.id and modalidad = 'manual' and estado in ('creado','en_proceso');
  if found then
    if v_pa.identificador_operacion is null then
      -- La orden quedó sin confirmar. Pasado un minuto se reintenta con el mismo
      -- registro, es decir con la misma clave de idempotencia.
      if v_pa.fecha_creacion > now() - interval '1 minute' then raise exception 'operacion_en_curso'; end if;
    elsif p_reiniciar or (v_pa.estado = 'creado' and v_pa.vence_en < now() + interval '5 minutes') then
      return jsonb_build_object('accion','cancelar_orden','orden_id',v_pa.identificador_operacion);
    elsif v_pa.estado = 'en_proceso' then
      raise exception 'pago_en_proceso';
    else
      return jsonb_build_object('accion','reutilizar','pago_id',v_pa.id,'url',v_pa.url_checkout);
    end if;
  else
    insert into public.pagos (cuota_id, afiliado_id, modalidad, importe, referencia_externa)
    values (v_cu.id, v_af.id, 'manual', v_cu.importe, public.nueva_referencia('pago'))
    returning * into v_pa;
  end if;

  return jsonb_build_object('accion','crear','pago_id',v_pa.id,'referencia',v_pa.referencia_externa,
    'importe',v_pa.importe,'email',v_af.email,
    'mes',v_cu.periodo_mes,'anio',v_cu.periodo_anio);
end $$;

create or replace function public.registrar_orden(p_pago uuid, p_orden text, p_url text, p_minutos int)
returns void language sql security definer set search_path = '' as $$
  update public.pagos set identificador_operacion = p_orden, url_checkout = p_url,
         vence_en = now() + make_interval(mins => p_minutos)
   where id = p_pago and (identificador_operacion is null or identificador_operacion = p_orden)
$$;

-- Mercado Pago rechazó la creación de la orden: se libera la cuota.
create or replace function public.descartar_pago(p_pago uuid, p_detalle text)
returns void language sql security definer set search_path = '' as $$
  update public.pagos set estado = 'cancelado', estado_detalle = left(p_detalle, 200)
   where id = p_pago and identificador_operacion is null and estado = 'creado'
$$;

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

create or replace function public.pago_de_usuario(p_user uuid, p_pago uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pago_id', p.id, 'orden_id', p.identificador_operacion, 'modalidad', p.modalidad,
      'estado', p.estado, 'detalle', p.estado_detalle, 'importe', p.importe,
      'cuota_id', c.id, 'mes', c.periodo_mes, 'anio', c.periodo_anio)
    from public.pagos p join public.afiliados a on a.id = p.afiliado_id join public.cuotas c on c.id = p.cuota_id
   where p.id = p_pago and a.user_id = p_user
$$;

-- -------------------------------------------------------------- Suscripciones
create or replace function public.preparar_suscripcion(p_user uuid, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_af public.afiliados; v_su public.suscripciones; v_cat public.categorias; v_cu public.cuotas;
        v_mes date := date_trunc('month', public.hoy_argentina())::date; v_inicio timestamptz; v_importe numeric;
begin
  select * into v_af from public.afiliados where user_id = p_user for update;
  if not found then raise exception 'afiliado_no_vinculado'; end if;
  if v_af.estado <> 'activo' then raise exception 'afiliado_inactivo'; end if;
  select * into strict v_cat from public.categorias where id = v_af.categoria_id;

  select * into v_su from public.suscripciones
   where afiliado_id = v_af.id and estado in ('pendiente','activa','pausada');
  if found then
    if v_su.estado <> 'pendiente' then raise exception 'suscripcion_existente'; end if;
    if v_su.identificador_mercado_pago is not null then
      -- Una adhesión sin terminar se reemplaza para recalcular importe y fecha de inicio.
      return jsonb_build_object('accion','cancelar','mp_id',v_su.identificador_mercado_pago);
    end if;
    if v_su.fecha_alta > now() - interval '1 minute' then raise exception 'operacion_en_curso'; end if;
    update public.suscripciones set estado = 'cancelada', fecha_cancelacion = now() where id = v_su.id;
  end if;

  -- El primer débito cubre el mes actual si está impago; si no, arranca en el
  -- primer mes sin pagar, para no cobrar un período ya abonado.
  v_cu := public.asegurar_cuota(v_af.id, extract(year from v_mes)::int, extract(month from v_mes)::int);
  v_importe := v_cu.importe;
  if v_cu.estado in ('pagada','en_proceso') then
    loop
      v_mes := (v_mes + interval '1 month')::date;
      select * into v_cu from public.cuotas where afiliado_id = v_af.id
         and periodo_anio = extract(year from v_mes)::int and periodo_mes = extract(month from v_mes)::int;
      exit when not found or v_cu.estado not in ('pagada','en_proceso');
    end loop;
    v_importe := coalesce(v_cu.importe, v_cat.importe_mensual);
    v_inicio := (v_mes + (select dia_vencimiento - 1 from public.configuracion) + time '12:00')
                at time zone 'America/Argentina/Buenos_Aires';
  end if;

  insert into public.suscripciones (afiliado_id, categoria_id, importe, email_pagador, proximo_cobro)
  values (v_af.id, v_cat.id, v_importe, lower(trim(p_email)), v_inicio) returning * into v_su;

  return jsonb_build_object('accion','crear','suscripcion_id',v_su.id,'referencia',v_su.referencia_externa,
    'importe',v_su.importe,'email',v_su.email_pagador,'inicio',v_inicio,
    'motivo', left('Cuota mensual ' || v_cat.nombre, 60),
    -- Checkouts manuales abiertos sobre la cuota que va a cobrar el débito.
    'ordenes_a_cancelar', coalesce((select jsonb_agg(p.identificador_operacion) from public.pagos p
        join public.cuotas c on c.id = p.cuota_id
       where p.afiliado_id = v_af.id and p.modalidad = 'manual' and p.estado = 'creado'
         and p.identificador_operacion is not null
         and c.periodo_anio = extract(year from v_mes)::int and c.periodo_mes = extract(month from v_mes)::int), '[]'));
end $$;

create or replace function public.registrar_suscripcion(p_suscripcion uuid, p_mp_id text, p_url text)
returns void language sql security definer set search_path = '' as $$
  update public.suscripciones set identificador_mercado_pago = p_mp_id, url_adhesion = p_url
   where id = p_suscripcion and (identificador_mercado_pago is null or identificador_mercado_pago = p_mp_id)
$$;

create or replace function public.descartar_suscripcion(p_suscripcion uuid)
returns void language sql security definer set search_path = '' as $$
  update public.suscripciones set estado = 'cancelada', fecha_cancelacion = now()
   where id = p_suscripcion and identificador_mercado_pago is null and estado = 'pendiente'
$$;

create or replace function public.suscripcion_vigente(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'mp_id', s.identificador_mercado_pago, 'estado', s.estado)
    from public.suscripciones s join public.afiliados a on a.id = s.afiliado_id
   where a.user_id = p_user and s.estado in ('pendiente','activa','pausada')
$$;

create or replace function public.aplicar_suscripcion(
  p_mp_id text, p_referencia text, p_estado text, p_importe numeric, p_moneda text,
  p_proximo timestamptz, p_medio text, p_actualizado timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.suscripciones; v_nuevo text; v_af uuid;
begin
  select afiliado_id into v_af from public.suscripciones
   where identificador_mercado_pago = p_mp_id or referencia_externa = p_referencia limit 1;
  if not found then return 'ajena'; end if;
  perform 1 from public.afiliados where id = v_af for update;
  select * into v from public.suscripciones
   where identificador_mercado_pago = p_mp_id or referencia_externa = p_referencia
   order by (identificador_mercado_pago = p_mp_id) desc nulls last limit 1 for update;

  if v.referencia_externa is distinct from p_referencia
     or (v.identificador_mercado_pago is not null and v.identificador_mercado_pago <> p_mp_id) then
    perform public.registrar_incidencia('suscripcion_no_coincide', p_mp_id, null, v.id,
      jsonb_build_object('referencia', p_referencia));
    return 'no_coincide';
  end if;
  if v.actualizado_proveedor is not null and p_actualizado < v.actualizado_proveedor then return 'desactualizada'; end if;

  v_nuevo := case p_estado when 'pending' then 'pendiente' when 'authorized' then 'activa'
                           when 'paused' then 'pausada' when 'cancelled' then 'cancelada' when 'canceled' then 'cancelada' end;
  if v_nuevo is null then
    perform public.registrar_incidencia('estado_desconocido', p_mp_id, null, v.id, jsonb_build_object('estado', p_estado));
    return 'estado_desconocido';
  end if;

  -- Acá está dada de baja pero en Mercado Pago sigue viva: el backend la cancela allá.
  if v.estado = 'cancelada' and v_nuevo <> 'cancelada' then
    update public.suscripciones set identificador_mercado_pago = p_mp_id where id = v.id;
    return 'huerfana';
  end if;
  if p_moneda is distinct from 'ARS' then
    perform public.registrar_incidencia('moneda_no_coincide', p_mp_id, null, v.id, jsonb_build_object('moneda', p_moneda));
  end if;

  update public.suscripciones set identificador_mercado_pago = p_mp_id, estado = v_nuevo,
    importe = coalesce(p_importe, importe), medio_pago = coalesce(p_medio, medio_pago),
    proximo_cobro = case when v_nuevo = 'cancelada' then null else coalesce(p_proximo, proximo_cobro) end,
    fecha_autorizacion = case when v_nuevo = 'activa' then coalesce(fecha_autorizacion, now()) else fecha_autorizacion end,
    fecha_cancelacion = case when v_nuevo = 'cancelada' then coalesce(fecha_cancelacion, now()) end,
    actualizado_proveedor = p_actualizado
  where id = v.id;
  return v_nuevo;
end $$;

-- Aplica un cobro recurrente. Devuelve el resultado y las órdenes manuales que
-- quedaron abiertas sobre una cuota recién pagada, para cancelarlas.
create or replace function public.aplicar_cobro(
  p_cobro text, p_mp_suscripcion text, p_estado_cobro text, p_pago_id text, p_pago_estado text, p_detalle text,
  p_importe numeric, p_moneda text, p_fecha_debito timestamptz, p_intento int, p_actualizado timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_su public.suscripciones; v_pa public.pagos; v_cu public.cuotas; v_existe boolean;
        v_nuevo text; v_mes date; v_cuota_anterior uuid; v_ordenes jsonb := '[]';
begin
  select * into v_su from public.suscripciones where identificador_mercado_pago = p_mp_suscripcion;
  if not found then return jsonb_build_object('resultado','ajeno'); end if;
  perform 1 from public.afiliados where id = v_su.afiliado_id for update;

  v_nuevo := case
    when p_pago_estado = 'approved' then 'aprobado'
    when p_pago_estado = 'refunded' then 'reintegrado'
    when p_pago_estado = 'charged_back' then 'contracargo'
    when p_pago_estado in ('pending','authorized','in_process','in_mediation') then 'en_proceso'
    when p_pago_estado = 'rejected' then 'rechazado'
    when p_pago_estado = 'cancelled' or p_estado_cobro = 'cancelled' then 'cancelado'
    when p_estado_cobro = 'processed' then 'rechazado'     -- agotó los reintentos sin cobrar
    when p_estado_cobro = 'recycling' then 'en_proceso'
  end;
  -- Cobro agendado que todavía no se intentó: no hay nada que registrar.
  if v_nuevo is null then return jsonb_build_object('resultado','programado'); end if;

  select * into v_pa from public.pagos where modalidad = 'suscripcion' and identificador_operacion = p_cobro for update;
  v_existe := found;
  if v_existe and p_actualizado < v_pa.actualizado_proveedor then
    return jsonb_build_object('resultado','desactualizado');
  end if;
  -- Una disputa abierta no quita el pago hasta que se resuelva.
  if v_existe and v_pa.estado = 'aprobado' and p_pago_estado = 'in_mediation' then v_nuevo := 'aprobado'; end if;

  if v_existe then
    select * into strict v_cu from public.cuotas where id = v_pa.cuota_id;
    v_mes := make_date(v_cu.periodo_anio, v_cu.periodo_mes, 1);
  else
    v_mes := date_trunc('month', p_fecha_debito at time zone 'America/Argentina/Buenos_Aires')::date;
    v_cu := public.asegurar_cuota(v_su.afiliado_id, extract(year from v_mes)::int, extract(month from v_mes)::int);
  end if;
  v_cuota_anterior := v_cu.id;

  if v_nuevo = 'aprobado' and (not v_existe or v_pa.estado <> 'aprobado') then
    -- Si el afiliado ya pagó ese mes a mano, el débito cubre el siguiente mes impago.
    while exists (select 1 from public.pagos where cuota_id = v_cu.id and estado = 'aprobado'
                   and identificador_operacion is distinct from p_cobro) loop
      v_mes := (v_mes + interval '1 month')::date;
      v_cu := public.asegurar_cuota(v_su.afiliado_id, extract(year from v_mes)::int, extract(month from v_mes)::int);
    end loop;
    if p_moneda is distinct from 'ARS' or p_importe is distinct from v_cu.importe then
      v_nuevo := 'observado';
      perform public.registrar_incidencia('importe_no_coincide', p_cobro, v_pa.id, v_su.id,
        jsonb_build_object('esperado', v_cu.importe, 'cobrado', p_importe, 'moneda', p_moneda));
    end if;
  end if;

  if v_existe then
    update public.pagos set cuota_id = v_cu.id, estado = v_nuevo, estado_detalle = p_detalle,
      identificador_pago = coalesce(p_pago_id, identificador_pago), importe = coalesce(p_importe, importe),
      intento = p_intento, reintentara = (p_estado_cobro = 'recycling' and v_nuevo = 'rechazado'),
      actualizado_proveedor = p_actualizado,
      fecha_confirmacion = case when v_nuevo in ('aprobado','observado')
                                then coalesce(fecha_confirmacion, p_actualizado, now()) else fecha_confirmacion end
    where id = v_pa.id;
  else
    insert into public.pagos (cuota_id, afiliado_id, modalidad, identificador_operacion, identificador_pago,
      identificador_suscripcion, importe, estado, estado_detalle, intento, reintentara, actualizado_proveedor, fecha_confirmacion)
    values (v_cu.id, v_su.afiliado_id, 'suscripcion', p_cobro, p_pago_id, p_mp_suscripcion,
      coalesce(p_importe, v_su.importe), v_nuevo, p_detalle, p_intento,
      p_estado_cobro = 'recycling' and v_nuevo = 'rechazado', p_actualizado,
      case when v_nuevo in ('aprobado','observado') then coalesce(p_actualizado, now()) end);
  end if;

  perform public.recalcular_cuota(v_cu.id);
  if v_cuota_anterior <> v_cu.id then perform public.recalcular_cuota(v_cuota_anterior); end if;

  if v_nuevo = 'aprobado' then
    select coalesce(jsonb_agg(identificador_operacion), '[]') into v_ordenes from public.pagos
     where cuota_id = v_cu.id and modalidad = 'manual' and estado in ('creado','en_proceso')
       and identificador_operacion is not null;
  end if;
  return jsonb_build_object('resultado', v_nuevo, 'ordenes_a_cancelar', v_ordenes);
end $$;

create or replace function public.cobro_por_pago(p_pago_id text)
returns text language sql stable security definer set search_path = '' as $$
  select identificador_operacion from public.pagos
   where modalidad = 'suscripcion' and identificador_pago = p_pago_id limit 1
$$;

-- ------------------------------------------------------------------- Webhooks
create or replace function public.registrar_evento(p_identificador text, p_tipo text, p_recurso text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.webhook_eventos;
begin
  insert into public.webhook_eventos (identificador_evento, tipo_evento, recurso_id)
  values (p_identificador, p_tipo, p_recurso)
  on conflict (proveedor, identificador_evento) do update set intentos = public.webhook_eventos.intentos + 1
  returning * into v;
  return jsonb_build_object('id', v.id, 'procesado', v.procesado);
end $$;

create or replace function public.cerrar_evento(p_evento uuid, p_resultado text, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update public.webhook_eventos set procesado = (p_error is null), resultado = p_resultado,
         error = left(p_error, 500), fecha_procesado = case when p_error is null then now() end
   where id = p_evento
$$;

-- -------------------------------------------------------------- Mantenimiento
create or replace function public.pendientes_de_conciliar()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ordenes', (select coalesce(jsonb_agg(identificador_operacion), '[]') from (
        select identificador_operacion from public.pagos
         where modalidad = 'manual' and estado in ('creado','en_proceso') and identificador_operacion is not null
         order by fecha_creacion limit 200) o),
    'suscripciones', (select coalesce(jsonb_agg(identificador_mercado_pago), '[]')
        from public.suscripciones where estado in ('pendiente','activa','pausada')
         and identificador_mercado_pago is not null))
$$;

-- Qué hay que hacer en Mercado Pago con una suscripción viva: cancelarla si el
-- afiliado se dio de baja, o ajustar el importe si cambió su categoría o el precio.
create or replace function public.ajuste_de_suscripcion(p_mp_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_su public.suscripciones; v_af public.afiliados; v_mes date; v_importe numeric;
begin
  select * into v_su from public.suscripciones where identificador_mercado_pago = p_mp_id;
  if not found or v_su.estado = 'cancelada' then return jsonb_build_object('accion','ninguna'); end if;
  select * into strict v_af from public.afiliados where id = v_su.afiliado_id;
  if v_af.estado = 'baja' then return jsonb_build_object('accion','cancelar'); end if;

  -- Si la cuota del próximo débito ya existe manda su importe; si no, el precio vigente.
  v_mes := (v_su.proximo_cobro at time zone 'America/Argentina/Buenos_Aires')::date;
  select importe into v_importe from public.cuotas
   where afiliado_id = v_af.id and estado <> 'pagada'
     and periodo_anio = extract(year from v_mes)::int and periodo_mes = extract(month from v_mes)::int;
  if v_importe is null then select importe_mensual into v_importe from public.categorias where id = v_af.categoria_id; end if;
  update public.suscripciones set categoria_id = v_af.categoria_id where id = v_su.id and categoria_id <> v_af.categoria_id;

  -- La API no permite cambiar el importe de una suscripción pausada.
  if v_importe = v_su.importe or v_su.estado = 'pausada' then return jsonb_build_object('accion','ninguna'); end if;
  return jsonb_build_object('accion','cambiar_importe','importe',v_importe);
end $$;

-- Todo lo anterior es exclusivo del backend.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.mi_afiliado_id() to authenticated;
grant execute on all functions in schema public to service_role;
