-- =====================================================================
-- Etapa 2 · Generación de cuotas y altas de afiliados
-- =====================================================================

-- Devuelve la cuota del período y la crea si todavía no existe.
create or replace function public.asegurar_cuota(p_afiliado uuid, p_anio int, p_mes int)
returns public.cuotas language plpgsql security definer set search_path = '' as $$
declare v public.cuotas;
begin
  insert into public.cuotas (afiliado_id, categoria_id, periodo_mes, periodo_anio, importe, fecha_vencimiento)
  select a.id, c.id, p_mes, p_anio, c.importe_mensual,
         make_date(p_anio, p_mes, (select dia_vencimiento from public.configuracion))
    from public.afiliados a join public.categorias c on c.id = a.categoria_id
   where a.id = p_afiliado
  on conflict (afiliado_id, periodo_anio, periodo_mes) do nothing;

  select * into strict v from public.cuotas
   where afiliado_id = p_afiliado and periodo_anio = p_anio and periodo_mes = p_mes;
  return v;
end $$;

-- El estado de la cuota se deduce siempre de sus pagos; nadie lo escribe a mano.
create or replace function public.recalcular_cuota(p_cuota uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_pagada timestamptz; v_proceso boolean;
begin
  select coalesce(fecha_confirmacion, now()) into v_pagada
    from public.pagos where cuota_id = p_cuota and estado = 'aprobado';
  select exists (select 1 from public.pagos where cuota_id = p_cuota and estado = 'en_proceso') into v_proceso;

  update public.cuotas set
    estado = case when v_pagada is not null then 'pagada'
                  when v_proceso then 'en_proceso'
                  when fecha_vencimiento < public.hoy_argentina() then 'vencida'
                  else 'pendiente' end,
    fecha_pago = v_pagada
  where id = p_cuota;
end $$;

-- Tarea diaria: genera las cuotas del mes y marca las vencidas. Repetirla no duplica nada.
create or replace function public.mantenimiento_cuotas()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_hoy date := public.hoy_argentina(); v_nuevas int; v_vencidas int;
begin
  insert into public.cuotas (afiliado_id, categoria_id, periodo_mes, periodo_anio, importe, fecha_vencimiento)
  select a.id, c.id, extract(month from v_hoy)::int, extract(year from v_hoy)::int, c.importe_mensual,
         make_date(extract(year from v_hoy)::int, extract(month from v_hoy)::int,
                   (select dia_vencimiento from public.configuracion))
    from public.afiliados a join public.categorias c on c.id = a.categoria_id
   where a.estado = 'activo' and a.fecha_alta <= v_hoy
  on conflict (afiliado_id, periodo_anio, periodo_mes) do nothing;
  get diagnostics v_nuevas = row_count;

  update public.cuotas set estado = 'vencida' where estado = 'pendiente' and fecha_vencimiento < v_hoy;
  get diagnostics v_vencidas = row_count;
  return jsonb_build_object('cuotas_generadas', v_nuevas, 'cuotas_vencidas', v_vencidas);
end $$;

-- Da de alta la ficha de un usuario y emite sus cuotas desde el mes de alta.
create or replace function public.alta_afiliado(
  p_user uuid, p_nombre text, p_apellido text, p_email text, p_categoria uuid, p_fecha_alta date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_mes date;
begin
  insert into public.afiliados (user_id, nombre, apellido, email, categoria_id, fecha_alta)
  values (p_user, p_nombre, p_apellido, lower(p_email), p_categoria, p_fecha_alta)
  returning id into v_id;
  v_mes := date_trunc('month', p_fecha_alta)::date;
  while v_mes <= public.hoy_argentina() loop
    perform public.recalcular_cuota((public.asegurar_cuota(
      v_id, extract(year from v_mes)::int, extract(month from v_mes)::int)).id);
    v_mes := (v_mes + interval '1 month')::date;
  end loop;
  return v_id;
end $$;
