-- Formatos agregados el 13/12/2026 (ya aplicados en la base de producción).
insert into public.formatos (nombre, orden)
select v.nombre, v.orden
from (values ('IA', 4), ('Carrusel', 5), ('Ranked', 6), ('Versus', 7), ('Shapping', 8)) as v(nombre, orden)
where not exists (select 1 from public.formatos f where f.nombre = v.nombre);
