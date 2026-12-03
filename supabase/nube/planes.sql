-- TAOS Nube · Planes Gratis y Pro de Segundo Cerebro (freemium aprobado por Rigo). SOLO para el servidor de TAOS Nube.
-- Se puede correr las veces que haga falta. No borra ni cambia datos (solo agrega la columna «tipo» a las preguntas).
-- Gratis: 25 documentos, 50 notas, 5 preguntas abiertas a Tao al mes. Pro: 500 documentos, notas sin límite, 100 preguntas.
-- Las preguntas por tus datos (CURP, RFC, NSS…) NO cuentan. En los dos planes: una pregunta cada 5 segundos como máximo.
-- Al dejar de pagar no se borra nada: los documentos y notas de más se pueden ver y borrar, pero no cambiar.

-- ¿Es Pro? (la misma regla que Administrador Tao; se repite aquí para que este archivo funcione solo)
create or replace function public.taos_es_pro(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.suscripciones s
    where s.user_id = uid and (s.estado in ('activa', 'gracia') or (s.estado = 'cancelada' and s.vence > now()))
  );
$$;
revoke all on function public.taos_es_pro(uuid) from public, anon, authenticated;

create or replace function public.taos_tope_cerebro(recurso text, pro boolean) returns int
language sql immutable set search_path = public as $$
  select case recurso
    when 'documentos' then case when pro then 500 else 25 end
    when 'notas' then case when pro then null else 50 end
    when 'preguntas_mes' then case when pro then 100 else 5 end
  end;
$$;
revoke all on function public.taos_tope_cerebro(text, boolean) from public, anon, authenticated;

-- Las preguntas se marcan: «abierta» (cuenta para el límite) o «dato» (tus datos: no cuenta)
alter table public.questions add column if not exists tipo text not null default 'abierta';
do $$ begin
  alter table public.questions add constraint questions_tipo check (tipo in ('abierta', 'dato'));
exception when duplicate_object then null; end $$;

-- Documentos y notas: tope al crear; al dejar de pagar, lo de más queda en solo lectura (se editan los más antiguos)
create or replace function public.taos_tope_cerebro_filas() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  recurso text := case tg_table_name when 'documents' then 'documentos' else 'notas' end;
  tope int;
  antes int;
begin
  -- Si la fila no es de quien tiene la sesión, no se revisa nada aquí: la regla «Solo el dueño» la rechaza después
  -- (así un límite nunca deja ver datos de otra persona). Con la llave secreta auth.uid() es null y sí se revisa.
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('taos-' || recurso || ':' || new.user_id::text, 0));
  tope := public.taos_tope_cerebro(recurso, public.taos_es_pro(new.user_id));
  if tope is null then return new; end if;
  if tg_op = 'INSERT' then
    execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into antes using new.user_id;
    if antes >= tope then raise exception 'TAOS_LIMITE:%', recurso using errcode = 'P0001'; end if;
  else
    execute format('select count(*) from public.%I where user_id = $1 and (created_at, id) < ($2, $3)', tg_table_name)
      into antes using new.user_id, old.created_at, old.id;
    if antes >= tope then raise exception 'TAOS_SOLO_LECTURA:%', recurso using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
revoke all on function public.taos_tope_cerebro_filas() from public, anon, authenticated;
drop trigger if exists taos_tope_documentos on public.documents;
create trigger taos_tope_documentos before insert or update on public.documents for each row execute function public.taos_tope_cerebro_filas();
drop trigger if exists taos_tope_notas on public.notes;
create trigger taos_tope_notas before insert or update on public.notes for each row execute function public.taos_tope_cerebro_filas();

-- Preguntas a Tao: anti-spam (las dos) y tope mensual (solo las abiertas; mes en hora de CDMX)
create or replace function public.taos_tope_preguntas() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tope int;
  usados int;
  inicio timestamptz := date_trunc('month', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
begin
  -- Si la fila no es de quien tiene la sesión, no se revisa nada aquí: la regla «Solo el dueño» la rechaza después
  -- (así un límite nunca deja ver datos de otra persona). Con la llave secreta auth.uid() es null y sí se revisa.
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('taos-preguntas:' || new.user_id::text, 0));
  if exists (select 1 from public.questions q where q.user_id = new.user_id and q.created_at > now() - interval '5 seconds') then
    raise exception 'TAOS_ESPERA:preguntas' using errcode = 'P0001';
  end if;
  if new.tipo = 'dato' then return new; end if;
  tope := public.taos_tope_cerebro('preguntas_mes', public.taos_es_pro(new.user_id));
  select count(*) into usados from public.questions q where q.user_id = new.user_id and q.tipo = 'abierta' and q.created_at >= inicio;
  if usados >= tope then raise exception 'TAOS_LIMITE:preguntas_mes' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function public.taos_tope_preguntas() from public, anon, authenticated;
drop trigger if exists taos_tope_preguntas on public.questions;
create trigger taos_tope_preguntas before insert on public.questions for each row execute function public.taos_tope_preguntas();
