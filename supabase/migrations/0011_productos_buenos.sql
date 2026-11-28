-- Productos del súper que salieron bien en el escáner (75 o más), para que Cecy los agregue a la lista de alimentos.
-- Anónimo: no guarda quién lo escaneó, solo el producto, el país y cuántas veces salió.
create table if not exists public.productos_buenos (
  codigo text primary key,
  nombre text not null,
  marca text,
  cantidad text,
  pais text,
  score int not null,
  nova int,
  ingredientes text,
  imagen text,
  veces int not null default 1,
  primera timestamptz not null default now(),
  ultima timestamptz not null default now(),
  agregado boolean not null default false
);
alter table public.productos_buenos enable row level security;
drop policy if exists nutri_all on public.productos_buenos;
create policy nutri_all on public.productos_buenos for all using (public.is_nutri()) with check (public.is_nutri());

create or replace function public.registrar_producto(p_codigo text, p_nombre text, p_marca text, p_cantidad text, p_pais text, p_score int, p_nova int, p_ingredientes text, p_imagen text)
returns void language sql security definer set search_path = public as $$
  insert into public.productos_buenos (codigo, nombre, marca, cantidad, pais, score, nova, ingredientes, imagen)
  select left(p_codigo, 20), left(p_nombre, 200), left(p_marca, 120), left(p_cantidad, 60), left(p_pais, 4), p_score, p_nova, left(p_ingredientes, 1500), left(p_imagen, 300)
  where auth.uid() is not null and p_score >= 75 and p_codigo ~ '^[0-9]{8,14}$'
  on conflict (codigo) do update set veces = productos_buenos.veces + 1, ultima = now(), score = excluded.score,
    pais = coalesce(productos_buenos.pais, excluded.pais);
$$;
grant execute on function public.registrar_producto(text, text, text, text, text, int, int, text, text) to authenticated;

-- Mensaje suave a los 3 días sin abrir la app: cuándo se le mandó (una vez por cada racha sin entrar).
alter table public.patients add column if not exists aviso_inactiva timestamptz;
