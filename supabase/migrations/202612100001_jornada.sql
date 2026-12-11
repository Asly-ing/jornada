begin;

create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  occupation text not null default '' check (length(occupation) <= 100),
  phone text not null default '' check (length(phone) <= 40),
  city text not null default '' check (length(city) <= 100),
  goal_alerts boolean not null default true,
  maintenance_alerts boolean not null default true,
  show_insights boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.catalog_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  kind text not null check (kind in ('platform', 'income_type', 'category')),
  name text not null check (length(btrim(name)) between 1 and 60),
  icon text not null default '' check (length(icon) <= 16),
  vehicle_cost boolean not null default false check (not vehicle_cost or kind = 'category'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id, kind)
);
create unique index catalog_unique_name on public.catalog_items (user_id, kind, lower(btrim(name)));

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users on delete cascade default auth.uid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  plate text not null default '' check (length(plate) <= 16),
  odometer integer not null check (odometer >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  period text not null check (period in ('dia', 'semana', 'mes')),
  amount integer not null check (amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period)
);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  vehicle_id uuid,
  started_at timestamptz not null default now(),
  ended_at timestamptz check (ended_at > started_at),
  start_km integer not null check (start_km >= 0),
  current_km integer not null check (current_km >= start_km),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, vehicle_id) references public.vehicles (user_id, id) on delete set null (vehicle_id)
);
create unique index shifts_one_active on public.shifts (user_id) where ended_at is null;
create index shifts_user_history on public.shifts (user_id, started_at desc);

create table public.movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  shift_id uuid,
  vehicle_id uuid,
  type text not null check (type in ('income', 'expense')),
  amount integer not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  source_id uuid,
  source_label text not null check (length(btrim(source_label)) between 1 and 60),
  source_kind text generated always as (case when type = 'income' then 'platform' else 'category' end) stored,
  income_type_id uuid check (type = 'income' or income_type_id is null),
  income_type_kind text generated always as ('income_type'::text) stored,
  subtype_label text not null default '' check (length(subtype_label) <= 60 and (type = 'income' or subtype_label = '')),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, shift_id) references public.shifts (user_id, id) on delete set null (shift_id),
  foreign key (user_id, vehicle_id) references public.vehicles (user_id, id) on delete set null (vehicle_id),
  foreign key (user_id, source_id, source_kind) references public.catalog_items (user_id, id, kind),
  foreign key (user_id, income_type_id, income_type_kind) references public.catalog_items (user_id, id, kind)
);
create index movements_user_history on public.movements (user_id, occurred_at desc, id);
create index movements_user_shift on public.movements (user_id, shift_id);
create index movements_user_vehicle on public.movements (user_id, vehicle_id);
create index movements_user_source on public.movements (user_id, source_id);
create index movements_user_income_type on public.movements (user_id, income_type_id);

create table public.maintenance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  vehicle_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  due_km integer not null check (due_km >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, vehicle_id) references public.vehicles (user_id, id) on delete cascade
);
create index maintenance_user_vehicle on public.maintenance (user_id, vehicle_id);

create function public.jornada_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array['profiles','catalog_items','vehicles','goals','shifts','movements','maintenance'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', table_name);
    execute format('create policy read_own on public.%I for select to authenticated using ((select auth.uid()) = user_id)', table_name);
    execute format('create policy create_own on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', table_name);
    execute format('create policy update_own on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', table_name);
    execute format('create policy delete_own on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', table_name);
    execute format('create trigger jornada_updated_at before update on public.%I for each row execute function public.jornada_touch_updated_at()', table_name);
  end loop;
end;
$$;

create function public.jornada_create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, name)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'name'), 100), ''), 'Usuario'))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

-- PostgreSQL disallows SET NULL on a foreign key that includes a generated column.
create function public.jornada_detach_catalog_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.kind = 'income_type' then
    update public.movements set income_type_id = null, subtype_label = old.name
    where user_id = old.user_id and income_type_id = old.id;
  else
    update public.movements set source_id = null, source_label = old.name
    where user_id = old.user_id and source_id = old.id;
  end if;
  return old;
end;
$$;

create trigger jornada_catalog_item_deleted before delete on public.catalog_items
for each row execute function public.jornada_detach_catalog_item();

revoke execute on function public.jornada_detach_catalog_item() from public, anon, authenticated;
revoke execute on function public.jornada_create_profile() from public, anon, authenticated;
revoke execute on function public.jornada_touch_updated_at() from public, anon, authenticated;
create trigger jornada_auth_user_created after insert on auth.users
for each row execute function public.jornada_create_profile();

commit;
