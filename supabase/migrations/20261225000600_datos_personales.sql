-- Datos personales del afiliado. Van en una tabla aparte de "afiliados", que puede leer
-- cualquiera que administre: estos los ve la propia persona y quien tenga habilitadas
-- las fichas o las solicitudes.
create table public.datos_personales (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dni text check (dni ~ '^[0-9]{7,8}$'),
  fecha_nacimiento date check (fecha_nacimiento >= '1900-01-01'),
  telefono text check (telefono ~ '^\+?[0-9]{6,15}$'),
  domicilio text check (length(btrim(domicilio)) between 3 and 160)
);
create index datos_personales_dni_idx on public.datos_personales(dni);
alter table public.datos_personales enable row level security;
revoke all on public.datos_personales from anon, authenticated;
grant select on public.datos_personales to authenticated;
grant select, insert, update, delete on public.datos_personales to service_role;
create policy "los mios o administro fichas" on public.datos_personales for select to authenticated
  using (user_id = (select auth.uid()) or (select public.puedo('fichas')) or (select public.puedo('solicitudes')));

/* Deja los datos en su forma única: DNI y teléfono sin puntos, espacios ni guiones. */
create function public.normalizar_personales(p jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, case k
      when 'dni' then regexp_replace(v, '[^0-9]', '', 'g')
      when 'telefono' then regexp_replace(v, '[^0-9+]', '', 'g')
      else btrim(v) end), '{}')
    from jsonb_each_text(p) as t(k, v)
   where k in ('dni', 'fecha_nacimiento', 'telefono', 'domicilio') and btrim(coalesce(v, '')) <> ''
$$;

/* Guarda solo los datos que vienen y anota cuáles cambiaron, sin copiar sus valores al historial. */
create function public.escribir_personales(p_user uuid, p_datos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.datos_personales; n public.datos_personales; v_campos text;
begin
  insert into public.datos_personales (user_id) values (p_user) on conflict do nothing;
  select * into v from public.datos_personales where user_id = p_user for update;
  n := jsonb_populate_record(v, public.normalizar_personales(p_datos));
  if n.fecha_nacimiento > public.hoy_argentina() then raise exception 'nacimiento_invalido'; end if;
  if n is not distinct from v then return; end if;
  update public.datos_personales set dni = n.dni, fecha_nacimiento = n.fecha_nacimiento, telefono = n.telefono, domicilio = n.domicilio where user_id = p_user;
  v_campos := concat_ws(', ', case when n.dni is distinct from v.dni then 'DNI' end,
    case when n.fecha_nacimiento is distinct from v.fecha_nacimiento then 'fecha de nacimiento' end,
    case when n.telefono is distinct from v.telefono then 'teléfono' end, case when n.domicilio is distinct from v.domicilio then 'domicilio' end);
  perform public.anotar('datos_personales', '', (select id from public.afiliados where user_id = p_user), null, jsonb_build_object('campos', v_campos));
exception when check_violation or datetime_field_overflow or invalid_datetime_format then raise exception 'datos_invalidos';
end $$;

/* La persona cambia su contacto cuando quiere. DNI y nacimiento los carga una sola vez:
   después los corrige la administración. */
create function public.cambiar_mis_datos(p_user uuid, p_datos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.datos_personales;
begin
  perform public.fijar_actor(p_user, 'afiliado');
  if not exists (select 1 from public.afiliados where user_id = p_user) then raise exception 'afiliado_no_vinculado'; end if;
  select * into v from public.datos_personales where user_id = p_user;
  if (v.dni is not null and p_datos ? 'dni') or (v.fecha_nacimiento is not null and p_datos ? 'fecha_nacimiento') then
    raise exception 'dato_fijo';
  end if;
  perform public.escribir_personales(p_user, p_datos);
  if p_datos ? 'email' then update public.afiliados set email = lower(btrim(p_datos ->> 'email')) where user_id = p_user; end if;
end $$;

create function public.actualizar_personales(p_admin uuid, p_afiliado uuid, p_datos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  perform public.exigir_permiso(p_admin, 'fichas');
  select user_id into v_user from public.afiliados where id = p_afiliado;
  if v_user is null then raise exception 'afiliado_inexistente'; end if;
  perform public.escribir_personales(v_user, p_datos);
end $$;

-- Del registro se toman el nombre y estos datos. Cualquier otra cosa que mande el
-- navegador se ignora, y un dato mal formado queda vacío en lugar de impedir el alta.
create or replace function public.registrar_solicitud()
returns trigger language plpgsql security definer set search_path = '' as $$
declare d jsonb; k text;
begin
  if new.email_confirmed_at is not null and new.email is not null then
    insert into public.solicitudes (user_id, nombre, apellido, email)
    values (new.id,
            left(btrim(coalesce(new.raw_user_meta_data ->> 'nombre', '')), 80),
            left(btrim(coalesce(new.raw_user_meta_data ->> 'apellido', '')), 80),
            lower(new.email))
    on conflict (user_id) do nothing;
    if not found then return new; end if;
    d := public.normalizar_personales(coalesce(new.raw_user_meta_data, '{}'));
    insert into public.datos_personales (user_id) values (new.id) on conflict do nothing;
    foreach k in array array['dni', 'fecha_nacimiento', 'telefono', 'domicilio'] loop
      begin
        if k = 'fecha_nacimiento' and (d ->> k)::date > public.hoy_argentina() then continue; end if;
        execute format('update public.datos_personales set %1$I = ($1 ->> %1$L)::%2$s where user_id = $2', k,
          case k when 'fecha_nacimiento' then 'date' else 'text' end) using d, new.id;
      exception when others then null;
      end;
    end loop;
  end if;
  return new;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.mi_afiliado_id(), public.es_administrador(), public.hoy_argentina(), public.seguimiento(int), public.puedo(text),
  public.es_miembro(), public.participantes_sorteo(), public.se_puede_donar(), public.resumen_donaciones() to authenticated;
grant execute on all functions in schema public to service_role;
