-- Avisos de noche en 3 niveles (correr en Supabase → SQL Editor). Hora del centro de México = UTC-6.
-- Si un horario ya existe con el mismo nombre, cron.schedule lo reemplaza.
--   10:00 p. m. arranque del bloque (ejercicio) · 11:15 p. m. un aviso por hábito con tu racha · 12:30 a. m. última llamada
select cron.schedule('mi-semana-arranque', '0 4 * * *', $$
  select net.http_post(
    url := 'https://yuusedshkqztfzofcasq.supabase.co/functions/v1/bright-processor',
    headers := '{"Content-Type": "application/json", "x-cron-secret": "CRON_SECRET"}'::jsonb,
    body := '{"tipo": "noche", "nivel": 1}'::jsonb
  );
$$);

select cron.schedule('mi-semana-noche', '15 5 * * *', $$
  select net.http_post(
    url := 'https://yuusedshkqztfzofcasq.supabase.co/functions/v1/bright-processor',
    headers := '{"Content-Type": "application/json", "x-cron-secret": "CRON_SECRET"}'::jsonb,
    body := '{"tipo": "noche", "nivel": 2}'::jsonb
  );
$$);

select cron.schedule('mi-semana-antes-de-dormir', '30 6 * * *', $$
  select net.http_post(
    url := 'https://yuusedshkqztfzofcasq.supabase.co/functions/v1/bright-processor',
    headers := '{"Content-Type": "application/json", "x-cron-secret": "CRON_SECRET"}'::jsonb,
    body := '{"tipo": "noche", "nivel": 3}'::jsonb
  );
$$);

-- Para revisar que quedaron: select jobname, schedule from cron.job order by jobname;
