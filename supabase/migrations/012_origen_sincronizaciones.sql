-- 012 · Distinguir las sincronizaciones automáticas (cron diario) de las manuales
alter table public.sincronizaciones add column if not exists origen text not null default 'manual';
-- Las anteriores: el cron corre a las 9 UTC (6 de la mañana en Argentina)
update public.sincronizaciones set origen = 'auto'
where origen = 'manual' and extract(hour from created_at at time zone 'UTC') = 9 and etiqueta not like 'Portadas%';
create index if not exists sincronizaciones_origen_idx on public.sincronizaciones (origen, created_at desc);
