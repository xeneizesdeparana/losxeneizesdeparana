-- =====================================================================
-- Etapa 2 · Permisos y RLS
-- =====================================================================
-- Dos capas: (1) los usuarios solo tienen permiso de SELECT, nunca de
-- escritura; (2) RLS limita ese SELECT a sus propias filas.

create or replace function public.mi_afiliado_id()
returns uuid language sql stable security definer set search_path = ''
as $$ select id from public.afiliados where user_id = (select auth.uid()) $$;

revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
-- El permiso de ejecución a PUBLIC es global: por esquema no se puede quitar.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.mi_afiliado_id() to authenticated;

alter table public.configuracion   enable row level security;
alter table public.categorias      enable row level security;
alter table public.afiliados       enable row level security;
alter table public.cuotas          enable row level security;
alter table public.pagos           enable row level security;
alter table public.suscripciones   enable row level security;
alter table public.webhook_eventos enable row level security;
alter table public.incidencias     enable row level security;

grant select on public.categorias, public.afiliados, public.cuotas,
                public.pagos, public.suscripciones to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;

create policy "categorias visibles" on public.categorias for select to authenticated
  using (activa or id = (select categoria_id from public.afiliados where user_id = (select auth.uid())));
create policy "mi ficha" on public.afiliados for select to authenticated
  using (user_id = (select auth.uid()));
create policy "mis cuotas" on public.cuotas for select to authenticated
  using (afiliado_id = (select public.mi_afiliado_id()));
create policy "mis pagos" on public.pagos for select to authenticated
  using (afiliado_id = (select public.mi_afiliado_id()));
create policy "mis suscripciones" on public.suscripciones for select to authenticated
  using (afiliado_id = (select public.mi_afiliado_id()));
-- configuracion, webhook_eventos e incidencias no tienen políticas a propósito:
-- solo el backend puede leerlas.
