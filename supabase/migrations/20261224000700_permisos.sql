-- =====================================================================
-- Administración general y permisos por bloques
-- =====================================================================
-- "general" puede todo y es quien habilita a los demás. El resto ve afiliados,
-- fichas, cuotas, pagos y deudas, y solo modifica los bloques que tenga en
-- "permisos". Para sumar un bloque: agregarlo a la restricción de abajo, exigirlo
-- en su función con exigir_permiso() y listarlo en src/comun/permisos.ts.

alter table public.administradores
  add column general boolean not null default false,
  add column permisos text[] not null default '{}',
  add constraint permisos_check check (permisos <@ array[
    'pagos',         -- registrar y deshacer pagos en efectivo o transferencia
    'vencimientos',  -- fecha de cada cuota y día de vencimiento de cada persona
    'cuotas',        -- cambiar el importe de una cuota, anularla o agregarla
    'importes',      -- importe de las categorías y activar o desactivar su cobro
    'categorias',    -- nombre, beneficios, crear y quitar categorías
    'fichas',        -- datos, número, categoría y estado de cada afiliado
    'solicitudes',   -- aprobar o rechazar registros
    'reglas',        -- reglas generales
    'cambios'        -- ver el historial
  ]::text[]);
update public.administradores set general = true;

-- Con el cobro desactivado no se emiten cuotas de esa categoría. Arranca así hasta
-- que se carguen los importes definitivos.
alter table public.categorias add column cobro_activo boolean not null default false;

create or replace function public.tiene_permiso(p_user uuid, p_permiso text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.administradores where user_id = p_user and (general or p_permiso = any(permisos)))
$$;
create or replace function public.puedo(p_permiso text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.tiene_permiso((select auth.uid()), p_permiso)
$$;
create or replace function public.exigir_permiso(p_admin uuid, p_permiso text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.exigir_administrador(p_admin);
  if not public.tiene_permiso(p_admin, p_permiso) then raise exception 'sin_permiso'; end if;
end $$;

-- "general" no es un permiso que se pueda otorgar: nadie lo tiene en su lista.
alter policy "mi permiso" on public.administradores
  using (user_id = (select auth.uid()) or (select public.puedo('general')));
alter policy "mi solicitud o administro" on public.solicitudes
  using (user_id = (select auth.uid()) or (select public.puedo('solicitudes')));
alter policy "historial para la administracion" on public.cambios using ((select public.puedo('cambios')));

drop trigger anotar on public.categorias;
create trigger anotar after insert or update on public.categorias for each row execute function
  public.anotar_cambio('nombre,descripcion,importe_mensual,beneficios,activa,cobro_activo');

-- ------------------------------------------------ Emisión según el cobro
create or replace function public.mantenimiento_cuotas()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_hoy date := public.hoy_argentina(); v_anio int := extract(year from v_hoy); v_mes int := extract(month from v_hoy);
        v_nuevas int := 0; v_vencidas int; v_af uuid;
begin
  update public.afiliados set categoria_id = categoria_proxima_id, categoria_proxima_id = null, categoria_proxima_desde = null
   where categoria_proxima_desde <= v_hoy;
  for v_af in select id from public.afiliados a where estado = 'activo' and cuotas_desde <= v_hoy
      and (select cobro_activo from public.categorias where id = public.categoria_en(a.id, date_trunc('month', v_hoy)::date))
      and not exists (select 1 from public.cuotas where afiliado_id = a.id and periodo_anio = v_anio and periodo_mes = v_mes) loop
    perform public.asegurar_cuota(v_af, v_anio, v_mes);
    v_nuevas := v_nuevas + 1;
  end loop;
  update public.cuotas set estado = 'vencida' where estado = 'pendiente' and fecha_vencimiento < v_hoy;
  get diagnostics v_vencidas = row_count;
  return jsonb_build_object('cuotas_generadas', v_nuevas, 'cuotas_vencidas', v_vencidas);
end $$;

create or replace function public.alta_afiliado(
  p_user uuid, p_nombre text, p_apellido text, p_email text, p_categoria uuid, p_fecha_alta date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_mes date := date_trunc('month', p_fecha_alta)::date; v_numero int; v_hasta int;
begin
  select alta_cobra_hasta_dia into v_hasta from public.configuracion;
  if extract(day from p_fecha_alta) > v_hasta then v_mes := (v_mes + interval '1 month')::date; end if;
  -- Saltea los números que la administración haya asignado a mano.
  loop
    v_numero := nextval(pg_get_serial_sequence('public.afiliados', 'numero_afiliado'));
    exit when not exists (select 1 from public.afiliados where numero_afiliado = v_numero);
  end loop;
  insert into public.afiliados (user_id, numero_afiliado, nombre, apellido, email, categoria_id, fecha_alta, cuotas_desde)
  values (p_user, v_numero, p_nombre, p_apellido, lower(p_email), p_categoria, p_fecha_alta, v_mes)
  returning id into v_id;
  while v_mes <= public.hoy_argentina() and (select cobro_activo from public.categorias where id = p_categoria) loop
    perform public.recalcular_cuota((public.asegurar_cuota(
      v_id, extract(year from v_mes)::int, extract(month from v_mes)::int)).id);
    v_mes := (v_mes + interval '1 month')::date;
  end loop;
  return v_id;
end $$;

create or replace function public.preparar_suscripcion(p_user uuid, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_af public.afiliados; v_su public.suscripciones; v_cat public.categorias; v_cu public.cuotas;
        v_actual date := date_trunc('month', public.hoy_argentina())::date; v_mes date; v_inicio timestamptz; v_importe numeric;
begin
  select * into v_af from public.afiliados where user_id = p_user for update;
  if not found then raise exception 'afiliado_no_vinculado'; end if;
  if v_af.estado <> 'activo' then raise exception 'afiliado_inactivo'; end if;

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
  if not (select cobro_activo from public.categorias where id = public.categoria_en(v_af.id, v_actual)) then
    raise exception 'cobro_desactivado';
  end if;
  v_mes := greatest(v_actual, v_af.cuotas_desde);
  if v_mes = v_actual then
    v_cu := public.asegurar_cuota(v_af.id, extract(year from v_mes)::int, extract(month from v_mes)::int);
  end if;
  if v_mes > v_actual or v_cu.estado in ('pagada','en_proceso','anulada') then
    loop
      select * into v_cu from public.cuotas where afiliado_id = v_af.id
         and periodo_anio = extract(year from v_mes)::int and periodo_mes = extract(month from v_mes)::int;
      exit when not found or v_cu.estado not in ('pagada','en_proceso','anulada');
      v_mes := (v_mes + interval '1 month')::date;
    end loop;
    v_inicio := (v_mes + (public.dia_vencimiento_de(v_af.id) - 1) + time '12:00')
                at time zone 'America/Argentina/Buenos_Aires';
  end if;
  select * into strict v_cat from public.categorias where id = public.categoria_en(v_af.id, v_mes);
  v_importe := coalesce(v_cu.importe, v_cat.importe_mensual);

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

-- -------------------------------- Cada acción exige el permiso de su bloque
create or replace function public.aprobar_solicitud(
  p_admin uuid, p_user uuid, p_nombre text, p_apellido text, p_categoria uuid, p_fecha_alta date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.solicitudes; v_id uuid; v_numero int;
begin
  perform public.exigir_permiso(p_admin, 'solicitudes');
  select * into v from public.solicitudes where user_id = p_user for update;
  if not found then raise exception 'solicitud_inexistente'; end if;
  if v.estado = 'aprobada' or exists (select 1 from public.afiliados where user_id = p_user) then
    raise exception 'solicitud_resuelta';
  end if;
  if btrim(p_nombre) = '' or btrim(p_apellido) = '' then raise exception 'nombre_invalido'; end if;
  if not exists (select 1 from public.categorias where id = p_categoria and activa) then
    raise exception 'categoria_invalida';
  end if;
  if p_fecha_alta > public.hoy_argentina() or p_fecha_alta < public.hoy_argentina() - interval '5 years' then
    raise exception 'fecha_invalida';
  end if;
  v_id := public.alta_afiliado(p_user, left(btrim(p_nombre), 80), left(btrim(p_apellido), 80), v.email, p_categoria, p_fecha_alta);
  update public.solicitudes set estado = 'aprobada', fecha_resolucion = now(), resuelta_por = p_admin where user_id = p_user;
  select numero_afiliado into v_numero from public.afiliados where id = v_id;
  return jsonb_build_object('afiliado_id', v_id, 'numero_afiliado', v_numero);
end $$;

create or replace function public.rechazar_solicitud(p_admin uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_permiso(p_admin, 'solicitudes');
  update public.solicitudes set estado = 'rechazada', fecha_resolucion = now(), resuelta_por = p_admin
   where user_id = p_user and estado = 'pendiente';
  if not found then raise exception 'solicitud_resuelta'; end if;
end $$;

create or replace function public.guardar_reglas(p_admin uuid, p_datos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_permiso(p_admin, 'reglas');
  update public.configuracion set
    dia_vencimiento = (p_datos ->> 'dia_vencimiento')::int, dias_primera_cuota = (p_datos ->> 'dias_primera_cuota')::int,
    alta_cobra_hasta_dia = (p_datos ->> 'alta_cobra_hasta_dia')::int, cambio_permitido = (p_datos ->> 'cambio_permitido')::boolean,
    cambio_desde = (p_datos ->> 'cambio_desde')::int, cambio_hasta = (p_datos ->> 'cambio_hasta')::int,
    cambio_rige = p_datos ->> 'cambio_rige'
  where id;
exception when check_violation or not_null_violation then raise exception 'reglas_invalidas';
end $$;

create or replace function public.agregar_cuota(p_admin uuid, p_afiliado uuid, p_anio int, p_mes int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.cuotas;
begin
  perform public.exigir_permiso(p_admin, 'cuotas');
  if not exists (select 1 from public.afiliados where id = p_afiliado) then raise exception 'afiliado_inexistente'; end if;
  if exists (select 1 from public.cuotas where afiliado_id = p_afiliado and periodo_anio = p_anio and periodo_mes = p_mes) then
    raise exception 'cuota_existente';
  end if;
  v := public.asegurar_cuota(p_afiliado, p_anio, p_mes);
  perform public.recalcular_cuota(v.id);
  perform public.anotar('cuotas_alta', p_mes || '/' || p_anio, p_afiliado, null, jsonb_build_object('importe', v.importe));
  return v.id;
end $$;

create or replace function public.registrar_pago(p_admin uuid, p_cuota uuid, p_medio text, p_fecha date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.cuotas;
begin
  perform public.exigir_permiso(p_admin, 'pagos');
  if p_medio not in ('efectivo','transferencia') then raise exception 'datos_invalidos'; end if;
  if p_fecha > public.hoy_argentina() then raise exception 'fecha_pago_invalida'; end if;
  v := public.cuota_editable(p_cuota);
  if v.anulada then raise exception 'cuota_anulada'; end if;
  insert into public.pagos (cuota_id, afiliado_id, proveedor, modalidad, importe, estado, fecha_confirmacion)
  values (v.id, v.afiliado_id, 'administracion', p_medio, v.importe, 'aprobado', (p_fecha + time '12:00') at time zone 'America/Argentina/Buenos_Aires');
  perform public.recalcular_cuota(v.id);
  perform public.anotar('pago_registrado', v.periodo_mes || '/' || v.periodo_anio, v.afiliado_id, null,
    jsonb_build_object('importe', v.importe, 'medio', p_medio, 'fecha', p_fecha));
  return public.ordenes_abiertas(v.id);
end $$;

create or replace function public.deshacer_pago(p_admin uuid, p_pago uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.pagos; v_cu public.cuotas;
begin
  perform public.exigir_permiso(p_admin, 'pagos');
  perform 1 from public.afiliados where id = (select afiliado_id from public.pagos where id = p_pago) for update;
  update public.pagos set estado = 'cancelado', estado_detalle = 'Anulado por la administración'
   where id = p_pago and proveedor = 'administracion' and estado = 'aprobado' returning * into v;
  if not found then raise exception 'pago_no_editable'; end if;
  perform public.recalcular_cuota(v.cuota_id);
  select * into v_cu from public.cuotas where id = v.cuota_id;
  perform public.anotar('pago_deshecho', v_cu.periodo_mes || '/' || v_cu.periodo_anio, v.afiliado_id,
    jsonb_build_object('importe', v.importe, 'medio', v.modalidad), null);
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
  if v_n.fecha_alta > v_hoy then raise exception 'fecha_invalida'; end if;
  if v_n.categoria_id <> v.categoria_id then
    if not exists (select 1 from public.categorias where id = v_n.categoria_id and activa) then raise exception 'categoria_invalida'; end if;
    -- La decisión de la administración reemplaza un cambio que estuviera programado.
    v_n.categoria_proxima_id := null; v_n.categoria_proxima_desde := null;
  end if;
  update public.afiliados set nombre = left(btrim(v_n.nombre), 80), apellido = left(btrim(v_n.apellido), 80), email = lower(btrim(v_n.email)),
    numero_afiliado = v_n.numero_afiliado, fecha_alta = v_n.fecha_alta, categoria_id = v_n.categoria_id, estado = v_n.estado,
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

create or replace function public.editar_cuota(p_admin uuid, p_cuota uuid, p_importe numeric, p_vencimiento date, p_anulada boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.cuotas;
begin
  perform public.exigir_administrador(p_admin);
  v := public.cuota_editable(p_cuota);
  if p_importe <> v.importe or p_anulada <> v.anulada then perform public.exigir_permiso(p_admin, 'cuotas'); end if;
  if p_vencimiento <> v.fecha_vencimiento then perform public.exigir_permiso(p_admin, 'vencimientos'); end if;
  update public.cuotas set importe = p_importe, fecha_vencimiento = p_vencimiento, anulada = p_anulada where id = p_cuota;
  perform public.recalcular_cuota(p_cuota);
  return public.ordenes_abiertas(p_cuota);
exception when check_violation then raise exception 'importe_invalido';
end $$;

create or replace function public.guardar_categoria(p_admin uuid, p_categoria uuid, p_datos jsonb, p_impagas boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.categorias; v_n public.categorias;
begin
  perform public.exigir_administrador(p_admin);
  if p_categoria is null then
    perform public.exigir_permiso(p_admin, 'categorias');
    perform public.exigir_permiso(p_admin, 'importes');
  else
    select * into v from public.categorias where id = p_categoria for update;
    if not found then raise exception 'categoria_invalida'; end if;
  end if;
  v_n := v;
  v_n.nombre := left(btrim(p_datos ->> 'nombre'), 60);
  v_n.descripcion := left(btrim(p_datos ->> 'descripcion'), 300);
  v_n.importe_mensual := (p_datos ->> 'importe_mensual')::numeric;
  v_n.activa := (p_datos ->> 'activa')::boolean;
  v_n.cobro_activo := (p_datos ->> 'cobro_activo')::boolean;
  v_n.beneficios := array(select left(btrim(b), 200) from jsonb_array_elements_text(p_datos -> 'beneficios') b where btrim(b) <> '');
  if coalesce(v_n.nombre, '') = '' then raise exception 'categoria_sin_nombre'; end if;

  if p_categoria is null then
    insert into public.categorias (nombre, descripcion, importe_mensual, beneficios, activa, cobro_activo)
    values (v_n.nombre, v_n.descripcion, v_n.importe_mensual, v_n.beneficios, v_n.activa, v_n.cobro_activo) returning * into v_n;
    return v_n.id;
  end if;
  if (v_n.nombre, v_n.descripcion, v_n.beneficios, v_n.activa) is distinct from (v.nombre, v.descripcion, v.beneficios, v.activa) then
    perform public.exigir_permiso(p_admin, 'categorias');
  end if;
  if p_impagas or (v_n.importe_mensual, v_n.cobro_activo) is distinct from (v.importe_mensual, v.cobro_activo) then
    perform public.exigir_permiso(p_admin, 'importes');
  end if;
  update public.categorias set nombre = v_n.nombre, descripcion = v_n.descripcion, importe_mensual = v_n.importe_mensual,
    beneficios = v_n.beneficios, activa = v_n.activa, cobro_activo = v_n.cobro_activo where id = p_categoria;
  if p_impagas then
    update public.cuotas c set importe = v_n.importe_mensual
     where categoria_id = p_categoria and estado in ('pendiente','vencida') and importe <> v_n.importe_mensual
       and not exists (select 1 from public.pagos where cuota_id = c.id and estado in ('creado','en_proceso'));
  end if;
  -- Al activar el cobro se emite enseguida la cuota del mes en curso.
  if v_n.cobro_activo and not v.cobro_activo then perform public.mantenimiento_cuotas(); end if;
  return p_categoria;
exception
  when unique_violation then raise exception 'categoria_repetida';
  when check_violation then raise exception 'importe_invalido';
end $$;

-- Solo se elimina una categoría que nunca se usó; si no, se saca de uso.
create or replace function public.quitar_categoria(p_admin uuid, p_categoria uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_nombre text;
begin
  perform public.exigir_permiso(p_admin, 'categorias');
  delete from public.categorias where id = p_categoria returning nombre into v_nombre;
  if not found then raise exception 'categoria_invalida'; end if;
  perform public.anotar('categoria_baja', v_nombre, null, null, null);
exception when foreign_key_violation or restrict_violation then raise exception 'categoria_en_uso';
end $$;

-- Quita una ficha cargada por error, sin movimientos de dinero. Todo lo borrado queda
-- copiado en el historial, y si era el último número, se vuelve a usar.
create or replace function public.quitar_ficha(p_admin uuid, p_afiliado uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.afiliados; v_copia jsonb;
begin
  perform public.exigir_permiso(p_admin, 'general');
  select * into v from public.afiliados where id = p_afiliado for update;
  if not found then raise exception 'afiliado_inexistente'; end if;
  if exists (select 1 from public.suscripciones where afiliado_id = v.id) or exists (select 1 from public.pagos
      where afiliado_id = v.id and (identificador_operacion is not null or estado not in ('creado','cancelado'))) then
    raise exception 'ficha_con_movimientos';
  end if;
  v_copia := jsonb_build_object('ficha', to_jsonb(v),
    'cuotas', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.cuotas c where afiliado_id = v.id),
    'pagos', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from public.pagos p where afiliado_id = v.id));
  update public.cambios set afiliado_id = null where afiliado_id = v.id;
  delete from public.pagos where afiliado_id = v.id;
  delete from public.cuotas where afiliado_id = v.id;
  delete from public.afiliados where id = v.id;
  update public.solicitudes set estado = 'rechazada', fecha_resolucion = now(), resuelta_por = p_admin where user_id = v.user_id;
  if v.numero_afiliado = (select last_value from public.afiliados_numero_afiliado_seq) then
    perform setval('public.afiliados_numero_afiliado_seq', v.numero_afiliado, false);
  end if;
  perform public.anotar('ficha_quitada', v.nombre || ' ' || v.apellido, null, v_copia, null);
end $$;

-- ------------------------------------------- Quién administra (solo general)
drop function public.nombrar_administrador(uuid, text);
create or replace function public.nombrar_administrador(p_admin uuid, p_email text, p_permisos text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform public.exigir_permiso(p_admin, 'general');
  select id into v from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if v is null then raise exception 'cuenta_inexistente'; end if;
  insert into public.administradores (user_id, permisos) values (v, p_permisos) on conflict do nothing;
  if not found then raise exception 'administrador_existente'; end if;
  perform public.anotar('administrador_alta', lower(btrim(p_email)), null, null, jsonb_build_object('permisos', p_permisos));
exception when check_violation then raise exception 'datos_invalidos';
end $$;

create or replace function public.guardar_permisos(p_admin uuid, p_user uuid, p_permisos text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v text[];
begin
  perform public.exigir_permiso(p_admin, 'general');
  select permisos into v from public.administradores where user_id = p_user and not general for update;
  if not found then raise exception 'administrador_general'; end if;
  update public.administradores set permisos = p_permisos where user_id = p_user;
  perform public.anotar('administrador_permisos', (select email from auth.users where id = p_user), null,
    jsonb_build_object('permisos', v), jsonb_build_object('permisos', p_permisos));
exception when check_violation then raise exception 'datos_invalidos';
end $$;

create or replace function public.quitar_administrador(p_admin uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_permiso(p_admin, 'general');
  delete from public.administradores where user_id = p_user and not general;
  if not found then raise exception 'administrador_general'; end if;
  perform public.anotar('administrador_baja', (select email from auth.users where id = p_user), null, null, null);
end $$;

-- Desde el editor SQL: nombra administración general.
create or replace function public.hacer_administrador(p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select id into v from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if v is null then raise exception 'No hay una cuenta con el correo % confirmado. Registrate primero en la app.', p_email; end if;
  insert into public.administradores (user_id, general) values (v, true) on conflict (user_id) do update set general = true;
  return 'Listo: ' || p_email || ' es administración general de la peña.';
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.mi_afiliado_id(), public.es_administrador(), public.hoy_argentina(), public.seguimiento(int), public.puedo(text) to authenticated;
grant execute on all functions in schema public to service_role;
