-- =====================================================================
-- Registro propio, solicitudes y panel de administración
-- =====================================================================
-- Cualquiera puede crear su cuenta, pero eso solo genera una solicitud. El
-- número lo asigna la base y la categoría la define la administración.

create table public.administradores (
  user_id uuid primary key references auth.users(id) on delete cascade,
  fecha_alta timestamptz not null default now()
);

create table public.solicitudes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  apellido text not null,
  email text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobada','rechazada')),
  fecha timestamptz not null default now(),
  fecha_resolucion timestamptz,
  resuelta_por uuid references auth.users(id) on delete set null
);
create index solicitudes_pendientes_idx on public.solicitudes(fecha) where estado = 'pendiente';
create index solicitudes_resuelta_por_idx on public.solicitudes(resuelta_por);

create or replace function public.es_administrador()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.administradores where user_id = (select auth.uid())) $$;

-- La solicitud nace cuando el correo está confirmado. Del registro solo se toman
-- nombre y apellido: cualquier otro dato que mande el navegador se ignora.
create or replace function public.registrar_solicitud()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and new.email is not null then
    insert into public.solicitudes (user_id, nombre, apellido, email)
    values (new.id,
            left(btrim(coalesce(new.raw_user_meta_data ->> 'nombre', '')), 80),
            left(btrim(coalesce(new.raw_user_meta_data ->> 'apellido', '')), 80),
            lower(new.email))
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;
create trigger al_confirmar_correo after insert or update of email_confirmed_at on auth.users
  for each row execute function public.registrar_solicitud();

-- ------------------------------------------------- Lectura del panel (RLS)
alter table public.administradores enable row level security;
alter table public.solicitudes     enable row level security;
revoke all on public.administradores, public.solicitudes from anon, authenticated;
grant select on public.administradores, public.solicitudes to authenticated;
grant select, insert, update, delete on public.administradores, public.solicitudes to service_role;

create policy "mi permiso" on public.administradores for select to authenticated
  using (user_id = (select auth.uid()));
create policy "mi solicitud o administro" on public.solicitudes for select to authenticated
  using (user_id = (select auth.uid()) or (select public.es_administrador()));
alter policy "categorias visibles" on public.categorias using (
  activa or (select public.es_administrador())
  or id = (select categoria_id from public.afiliados where user_id = (select auth.uid())));
alter policy "mi ficha" on public.afiliados
  using (user_id = (select auth.uid()) or (select public.es_administrador()));
alter policy "mis cuotas" on public.cuotas
  using (afiliado_id = (select public.mi_afiliado_id()) or (select public.es_administrador()));
alter policy "mis pagos" on public.pagos
  using (afiliado_id = (select public.mi_afiliado_id()) or (select public.es_administrador()));
alter policy "mis suscripciones" on public.suscripciones
  using (afiliado_id = (select public.mi_afiliado_id()) or (select public.es_administrador()));

-- Seguimiento anual. Devuelve un solo JSON para no toparse con el límite de
-- filas de la API. Corre con los permisos de quien consulta.
create or replace function public.seguimiento(p_anio int)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.es_administrador() then raise exception 'no_autorizado'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(f) order by f.apellido, f.nombre), '[]') from (
      select a.id, a.numero_afiliado, a.nombre, a.apellido, a.estado, a.categoria_id, c.nombre as categoria,
             coalesce(q.meses, '{}') as meses, coalesce(q.vencidas, 0) as vencidas, coalesce(q.deuda, 0) as deuda,
             exists (select 1 from public.suscripciones s where s.afiliado_id = a.id and s.estado = 'activa') as debito
        from public.afiliados a
        join public.categorias c on c.id = a.categoria_id
        left join (
          select afiliado_id,
                 jsonb_object_agg(periodo_mes, e) filter (where periodo_anio = p_anio) as meses,
                 count(*) filter (where e = 'vencida') as vencidas,
                 sum(importe) filter (where e = 'vencida') as deuda
            from (select *, case when estado = 'pendiente' and fecha_vencimiento < public.hoy_argentina()
                                 then 'vencida' else estado end as e from public.cuotas) x
           group by afiliado_id) q on q.afiliado_id = a.id) f);
end $$;

-- ------------------------------------------ Acciones (solo desde el backend)
create or replace function public.exigir_administrador(p_admin uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.administradores where user_id = p_admin) then
    raise exception 'no_autorizado';
  end if;
end $$;

create or replace function public.aprobar_solicitud(
  p_admin uuid, p_user uuid, p_nombre text, p_apellido text, p_categoria uuid, p_fecha_alta date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.solicitudes; v_id uuid; v_numero int;
begin
  perform public.exigir_administrador(p_admin);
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
  perform public.exigir_administrador(p_admin);
  update public.solicitudes set estado = 'rechazada', fecha_resolucion = now(), resuelta_por = p_admin
   where user_id = p_user and estado = 'pendiente';
  if not found then raise exception 'solicitud_resuelta'; end if;
end $$;

-- Cambia categoría o estado. Las cuotas ya emitidas conservan su importe.
-- Devuelve el débito vivo, si hay, para ajustarlo en Mercado Pago.
create or replace function public.actualizar_afiliado(p_admin uuid, p_afiliado uuid, p_categoria uuid, p_estado text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  perform public.exigir_administrador(p_admin);
  if p_estado not in ('activo','suspendido','baja') then raise exception 'estado_invalido'; end if;
  if not exists (select 1 from public.categorias where id = p_categoria
      and (activa or id = (select categoria_id from public.afiliados where id = p_afiliado))) then
    raise exception 'categoria_invalida';
  end if;
  update public.afiliados set categoria_id = p_categoria, estado = p_estado where id = p_afiliado;
  if not found then raise exception 'afiliado_inexistente'; end if;
  return (select identificador_mercado_pago from public.suscripciones
           where afiliado_id = p_afiliado and estado in ('pendiente','activa','pausada'));
end $$;

-- Para nombrar administradores desde el editor SQL. No está expuesta en la app.
create or replace function public.hacer_administrador(p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select id into v from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if v is null then raise exception 'No hay una cuenta con el correo % confirmado. Registrate primero en la app.', p_email; end if;
  insert into public.administradores (user_id) values (v) on conflict do nothing;
  return 'Listo: ' || p_email || ' administra la peña.';
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.mi_afiliado_id(), public.es_administrador(), public.hoy_argentina(), public.seguimiento(int) to authenticated;
grant execute on all functions in schema public to service_role;
