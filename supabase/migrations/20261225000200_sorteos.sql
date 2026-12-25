-- =====================================================================
-- Sorteos entre afiliados, a mano o automáticos una vez por mes
-- =====================================================================
-- El azar y la lista de participantes se resuelven acá: el navegador solo pide
-- "sortear" y nunca manda ganadores. Nada se ve en la sección hasta publicarlo.

alter table public.administradores drop constraint permisos_check;
alter table public.administradores add constraint permisos_check check (permisos <@ array[
  'pagos','vencimientos','cuotas','importes','categorias','fichas','solicitudes','reglas','cambios','mercado_pago',
  'sorteos',   -- crear, sortear, publicar y eliminar sorteos
  'noticias'   -- publicar en la sección Social
]::text[]);

-- Quién ve las secciones de la peña: afiliados que no estén dados de baja y administración.
create function public.es_miembro()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.es_administrador()
      or exists (select 1 from public.afiliados where user_id = (select auth.uid()) and estado <> 'baja')
$$;

-- "grupos" es una lista de { categoria_id, participan: 'al_dia' | 'todos', premios: [texto] }.
-- Sin categoria_id participan todas las categorías juntas. Cada premio tiene un ganador.
create table public.sorteos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (btrim(nombre) <> '' and length(nombre) <= 80),
  detalle text not null default '' check (length(detalle) <= 500),
  grupos jsonb not null,
  estado text not null default 'borrador' check (estado in ('borrador','sorteado','publicado')),
  automatico boolean not null default false,
  fecha_creacion timestamptz not null default now(),
  fecha_sorteo timestamptz,
  fecha_publicacion timestamptz,
  check ((estado = 'borrador') = (fecha_sorteo is null)),
  check ((estado = 'publicado') = (fecha_publicacion is not null))
);
-- Copia de los datos al momento del sorteo: no cambia si después cambia la ficha.
create table public.sorteo_ganadores (
  sorteo_id uuid not null references public.sorteos(id) on delete cascade,
  orden int not null,
  categoria text not null,
  premio text not null,
  participantes int not null,
  -- Sin afiliado ni número: el premio quedó vacante porque no alcanzaron los participantes.
  afiliado_id uuid references public.afiliados(id) on delete set null,
  numero_afiliado int,
  nombre text not null default '',
  apellido text not null default '',
  primary key (sorteo_id, orden)
);
create index sorteo_ganadores_afiliado_idx on public.sorteo_ganadores(afiliado_id);

create table public.sorteo_automatico (
  id boolean primary key default true check (id),
  activo boolean not null default false,
  nombre text not null default 'Sorteo {mes}' check (btrim(nombre) <> '' and length(nombre) <= 60),
  detalle text not null default '' check (length(detalle) <= 500),
  -- Si el mes no tiene ese día, se hace el último.
  dia int not null default 31 check (dia between 1 and 31),
  hora int not null default 20 check (hora between 0 and 23),
  publicar boolean not null default true,
  grupos jsonb not null default '[]',
  proximo timestamptz,
  check (activo = (proximo is not null))
);
insert into public.sorteo_automatico default values;

alter table public.sorteos enable row level security;
alter table public.sorteo_ganadores enable row level security;
alter table public.sorteo_automatico enable row level security;
revoke all on public.sorteos, public.sorteo_ganadores, public.sorteo_automatico from anon, authenticated;
grant select on public.sorteos, public.sorteo_ganadores, public.sorteo_automatico to authenticated;
grant select, insert, update, delete on public.sorteos, public.sorteo_ganadores, public.sorteo_automatico to service_role;
create policy "publicados o los administro" on public.sorteos for select to authenticated
  using ((estado = 'publicado' and (select public.es_miembro())) or (select public.puedo('sorteos')));
create policy "de un sorteo que puedo ver" on public.sorteo_ganadores for select to authenticated
  using (sorteo_id in (select id from public.sorteos));
create policy "solo quien administra sorteos" on public.sorteo_automatico for select to authenticated
  using ((select public.puedo('sorteos')));

-- ----------------------------------------------------------- Participantes
-- Solo afiliaciones activas. "Al día" es no tener ninguna cuota vencida sin pagar;
-- la del mes que todavía no venció no cuenta como deuda.
create function public.participantes_de(p_categoria uuid, p_participan text)
returns setof public.afiliados language sql stable security definer set search_path = '' as $$
  select a.* from public.afiliados a
   where a.estado = 'activo' and (p_categoria is null or a.categoria_id = p_categoria)
     and (p_participan = 'todos' or not exists (select 1 from public.cuotas c
            where c.afiliado_id = a.id and not c.anulada and c.estado not in ('pagada','anulada')
              and c.fecha_vencimiento < public.hoy_argentina()))
$$;

-- Cuántos participarían hoy en cada categoría, para mostrarlo al armar el sorteo.
create function public.participantes_sorteo()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.puedo('sorteos') then raise exception 'no_autorizado'; end if;
  return (select coalesce(jsonb_object_agg(c.id, jsonb_build_object(
      'al_dia', (select count(*) from public.participantes_de(c.id, 'al_dia')),
      'todos', (select count(*) from public.participantes_de(c.id, 'todos')))), '{}') from public.categorias c);
end $$;

create function public.grupos_validos(p_grupos jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g jsonb; v jsonb := '[]'; v_premios jsonb; v_cat uuid; v_vistas text[] := '{}';
begin
  if jsonb_typeof(p_grupos) is distinct from 'array' or jsonb_array_length(p_grupos) = 0 then raise exception 'sorteo_sin_categorias'; end if;
  for g in select value from jsonb_array_elements(p_grupos) loop
    v_cat := nullif(g ->> 'categoria_id', '')::uuid;
    if v_cat is not null and not exists (select 1 from public.categorias where id = v_cat) then raise exception 'categoria_invalida'; end if;
    if coalesce(v_cat::text, '') = any(v_vistas) or coalesce(g ->> 'participan', '') not in ('al_dia','todos') then raise exception 'datos_invalidos'; end if;
    v_vistas := v_vistas || coalesce(v_cat::text, '');
    select jsonb_agg(left(btrim(t), 120) order by n) into v_premios
      from jsonb_array_elements_text(g -> 'premios') with ordinality x(t, n) where btrim(t) <> '';
    if v_premios is null then raise exception 'sorteo_sin_premios'; end if;
    if jsonb_array_length(v_premios) > 50 then raise exception 'datos_invalidos'; end if;
    v := v || jsonb_build_array(jsonb_build_object('categoria_id', v_cat, 'participan', g ->> 'participan', 'premios', v_premios));
  end loop;
  return v;
end $$;

-- ------------------------------------------------------------- El sorteo
create function public.ganadores_en_texto(p_sorteo uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(categoria || ': ' || premio || ', ' || case when numero_afiliado is null then 'vacante'
      else nombre || ' ' || apellido || ' (' || lpad(numero_afiliado::text, greatest(4, length(numero_afiliado::text)), '0') || ')' end order by orden), '[]')
    from public.sorteo_ganadores where sorteo_id = p_sorteo
$$;

-- Devuelve cuántos ganadores hubo. Cada persona gana un premio como máximo por sorteo.
-- gen_random_uuid() usa el generador criptográfico de PostgreSQL.
create function public.realizar_sorteo(p_sorteo uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare v public.sorteos; g jsonb; v_cat uuid; v_nombre text; v_desde int := 0; v_ganadores int;
begin
  select * into v from public.sorteos where id = p_sorteo for update;
  delete from public.sorteo_ganadores where sorteo_id = v.id;
  for g in select value from jsonb_array_elements(v.grupos) loop
    v_cat := (g ->> 'categoria_id')::uuid;
    v_nombre := case when v_cat is null then 'Todas las categorías' else (select nombre from public.categorias where id = v_cat) end;
    continue when v_nombre is null;  -- la categoría se eliminó
    with mezcla as materialized (
      select a.id, a.numero_afiliado, a.nombre, a.apellido, row_number() over (order by gen_random_uuid()) as n
        from public.participantes_de(v_cat, g ->> 'participan') a
       where not exists (select 1 from public.sorteo_ganadores w where w.sorteo_id = v.id and w.afiliado_id = a.id))
    insert into public.sorteo_ganadores (sorteo_id, orden, categoria, premio, participantes, afiliado_id, numero_afiliado, nombre, apellido)
    select v.id, v_desde + p.n, v_nombre, p.premio, (select count(*) from mezcla), m.id, m.numero_afiliado, coalesce(m.nombre, ''), coalesce(m.apellido, '')
      from jsonb_array_elements_text(g -> 'premios') with ordinality p(premio, n) left join mezcla m on m.n = p.n;
    v_desde := v_desde + jsonb_array_length(g -> 'premios');
  end loop;
  select count(*) into v_ganadores from public.sorteo_ganadores where sorteo_id = v.id and numero_afiliado is not null;
  if v_ganadores = 0 then
    delete from public.sorteo_ganadores where sorteo_id = v.id;
    return 0;
  end if;
  update public.sorteos set estado = 'sorteado', fecha_sorteo = now(), fecha_publicacion = null where id = v.id;
  -- Cada sorteo queda anotado con sus ganadores, también si después se repite o se elimina.
  perform public.anotar('sorteo_realizado', v.nombre, null, null, jsonb_build_object('ganadores', public.ganadores_en_texto(v.id)));
  return v_ganadores;
end $$;

create function public.guardar_sorteo(p_admin uuid, p_sorteo uuid, p_datos jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.sorteos; v_grupos jsonb; v_id uuid;
begin
  perform public.exigir_permiso(p_admin, 'sorteos');
  v_grupos := public.grupos_validos(p_datos -> 'grupos');
  if p_sorteo is null then
    insert into public.sorteos (nombre, detalle, grupos)
    values (btrim(p_datos ->> 'nombre'), btrim(coalesce(p_datos ->> 'detalle', '')), v_grupos) returning id into v_id;
    return v_id;
  end if;
  select * into v from public.sorteos where id = p_sorteo for update;
  if not found then raise exception 'sorteo_inexistente'; end if;
  update public.sorteos set nombre = btrim(p_datos ->> 'nombre'), detalle = btrim(coalesce(p_datos ->> 'detalle', '')) where id = v.id;
  if v_grupos <> v.grupos then
    -- Si cambian los premios o quiénes participan, el resultado anterior ya no vale.
    if v.estado = 'publicado' then raise exception 'sorteo_publicado'; end if;
    delete from public.sorteo_ganadores where sorteo_id = v.id;
    update public.sorteos set grupos = v_grupos, estado = 'borrador', fecha_sorteo = null where id = v.id;
  end if;
  return v.id;
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

-- p_repetir evita que un doble toque o un reintento cambie los ganadores sin querer.
create function public.sortear(p_admin uuid, p_sorteo uuid, p_repetir boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.sorteos;
begin
  perform public.exigir_permiso(p_admin, 'sorteos');
  select * into v from public.sorteos where id = p_sorteo for update;
  if not found then raise exception 'sorteo_inexistente'; end if;
  if v.estado = 'publicado' then raise exception 'sorteo_publicado'; end if;
  if v.estado = 'sorteado' and not coalesce(p_repetir, false) then raise exception 'sorteo_hecho'; end if;
  if public.realizar_sorteo(v.id) = 0 then raise exception 'sin_participantes'; end if;
end $$;

create function public.publicar_sorteo(p_admin uuid, p_sorteo uuid, p_publicar boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.sorteos;
begin
  perform public.exigir_permiso(p_admin, 'sorteos');
  select * into v from public.sorteos where id = p_sorteo for update;
  if not found then raise exception 'sorteo_inexistente'; end if;
  if v.estado = 'borrador' then raise exception 'sorteo_sin_hacer'; end if;
  if (v.estado = 'publicado') = p_publicar then return; end if;
  update public.sorteos set estado = case when p_publicar then 'publicado' else 'sorteado' end,
    fecha_publicacion = case when p_publicar then now() end where id = v.id;
  perform public.anotar(case when p_publicar then 'sorteo_publicado' else 'sorteo_ocultado' end, v.nombre, null, null, null);
end $$;

create function public.quitar_sorteo(p_admin uuid, p_sorteo uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.sorteos; v_ganadores jsonb := public.ganadores_en_texto(p_sorteo);
begin
  perform public.exigir_permiso(p_admin, 'sorteos');
  delete from public.sorteos where id = p_sorteo returning * into v;
  if not found then raise exception 'sorteo_inexistente'; end if;
  if v.estado <> 'borrador' then
    perform public.anotar('sorteo_eliminado', v.nombre, null, jsonb_build_object('ganadores', v_ganadores), null);
  end if;
end $$;

-- ------------------------------------------------------------- Automático
create function public.proximo_sorteo(p_dia int, p_hora int, p_desde timestamptz)
returns timestamptz language sql stable set search_path = '' as $$
  select min(t) from (
    select (m + (least(p_dia, extract(day from m + interval '1 month -1 day')::int) - 1) + make_interval(hours => p_hora))
             at time zone 'America/Argentina/Buenos_Aires' as t
      from (select (date_trunc('month', p_desde at time zone 'America/Argentina/Buenos_Aires') + make_interval(months => i))::date as m
              from generate_series(0, 1) i) meses) x
   where t > p_desde
$$;

create function public.guardar_sorteo_automatico(p_admin uuid, p_datos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.sorteo_automatico; n public.sorteo_automatico;
begin
  perform public.exigir_permiso(p_admin, 'sorteos');
  select * into v from public.sorteo_automatico for update;
  n := jsonb_populate_record(v, p_datos - array['id','proximo']);
  if n.activo or n.grupos <> '[]' then n.grupos := public.grupos_validos(n.grupos); end if;
  update public.sorteo_automatico set activo = n.activo, nombre = btrim(n.nombre), detalle = btrim(n.detalle), dia = n.dia, hora = n.hora,
    publicar = n.publicar, grupos = n.grupos, proximo = case when n.activo then public.proximo_sorteo(n.dia, n.hora, now()) end;
  perform public.anotar('sorteo_automatico', '', null,
    jsonb_build_object('activo', v.activo, 'dia', v.dia, 'hora', v.hora, 'publicar', v.publicar),
    jsonb_build_object('activo', n.activo, 'dia', n.dia, 'hora', n.hora, 'publicar', n.publicar));
exception when check_violation or not_null_violation then raise exception 'datos_invalidos';
end $$;

-- La llama la base cada hora. Avanza "proximo" en la misma operación, así que no puede
-- hacer dos veces el del mes, y eliminar el resultado no lo vuelve a disparar.
create function public.ejecutar_sorteo_automatico()
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.sorteo_automatico; v_id uuid; v_nombre text;
begin
  select * into v from public.sorteo_automatico where activo and proximo <= now() for update skip locked;
  if not found then return null; end if;
  update public.sorteo_automatico set proximo = public.proximo_sorteo(v.dia, v.hora, now());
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

do $$ begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.schedule('sorteo-automatico', '0 * * * *', 'select public.ejecutar_sorteo_automatico()');
  end if;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.mi_afiliado_id(), public.es_administrador(), public.hoy_argentina(), public.seguimiento(int), public.puedo(text),
  public.es_miembro(), public.participantes_sorteo() to authenticated;
grant execute on all functions in schema public to service_role;
