-- Aviso de plan nuevo: la función de cada hora manda una notificación cuando hay un plan nuevo y marca aquí cuándo.
alter table public.plans add column if not exists avisado timestamptz;
-- Los planes que ya existen no se avisan.
update public.plans set avisado = now() where avisado is null;
