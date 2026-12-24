-- Programa la tarea diaria a las 03:15 de Argentina (06:15 UTC).
-- Ejecutar una vez en el editor SQL de cada proyecto, reemplazando los dos valores.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://REFERENCIA.supabase.co/functions/v1/mantenimiento', 'url_mantenimiento');
select vault.create_secret('EL_MISMO_VALOR_DE_CRON_SECRET', 'cron_secret');

select cron.schedule('mantenimiento-diario', '15 6 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'url_mantenimiento'),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 60000)
$$);
