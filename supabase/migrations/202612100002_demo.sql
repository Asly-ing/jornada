-- The administrative seed only accepts the dedicated Auth account.
begin;

create function public.jornada_seed_demo(demo_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  today timestamp := date_trunc('day', now() at time zone 'America/Bogota');
  demo_vehicle uuid;
  demo_shift uuid;
  working_day integer;
  record_time timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(demo_user::text, 0));
  if not exists (
    select 1 from auth.users
    where id = demo_user and email = 'demo@jornada.app'
      and raw_app_meta_data ->> 'jornada_demo' = 'true'
  ) then
    raise exception 'La semilla requiere la cuenta demo administrada de Jornada.';
  end if;

  delete from public.movements where user_id = demo_user;
  delete from public.shifts where user_id = demo_user;
  delete from public.vehicles where user_id = demo_user;
  delete from public.goals where user_id = demo_user;
  delete from public.catalog_items where user_id = demo_user;

  insert into public.profiles (user_id, name, occupation)
  values (demo_user, 'Usuario Demo', 'Conductor independiente')
  on conflict (user_id) do update set
    name = excluded.name, occupation = excluded.occupation, city = '', phone = '',
    goal_alerts = true, maintenance_alerts = true, show_insights = true;

  insert into public.catalog_items (user_id, kind, name, icon, vehicle_cost)
  select demo_user, kind, name, icon, vehicle_cost from (values
    ('platform', 'DiDi', '🚗', false), ('platform', 'Rappi', '🛵', false),
    ('platform', 'Uber', '🚙', false), ('platform', 'InDrive', '🏎', false),
    ('platform', 'Otro', '', false),
    ('income_type', 'Viaje', '', false), ('income_type', 'Bono', '', false),
    ('income_type', 'Propina', '', false), ('income_type', 'Otro', '', false),
    ('category', 'Combustible', '⛽', true), ('category', 'Alimentación', '🍔', false),
    ('category', 'Parqueadero', '🅿️', true), ('category', 'Peajes', '🛣️', true),
    ('category', 'Mantenimiento', '🔧', true), ('category', 'Datos', '📱', false),
    ('category', 'Plataformas', '💳', false), ('category', 'Fijos', '🏠', false),
    ('category', 'Otro', '➕', true)
  ) as sample(kind, name, icon, vehicle_cost);

  insert into public.goals (user_id, period, amount) values
    (demo_user, 'dia', 150000), (demo_user, 'semana', 800000), (demo_user, 'mes', 3000000);

  insert into public.vehicles (user_id, name, plate, odometer, created_at)
  values (demo_user, 'Yamaha FZ', 'XXX000', 42386, now() - interval '32 days')
  returning id into demo_vehicle;

  insert into public.maintenance (user_id, vehicle_id, name, due_km)
  values (demo_user, demo_vehicle, 'Cambio de aceite', 43586);

  for working_day in 0..31 loop
    continue when working_day >= 2 and working_day % 4 = 0;
    record_time := least(now(), (today - make_interval(days => working_day) + interval '7h 42m') at time zone 'America/Bogota');

    insert into public.shifts (user_id, vehicle_id, started_at, ended_at, start_km, current_km, created_at)
    values (
      demo_user, demo_vehicle, record_time,
      case when working_day > 0 then record_time + make_interval(hours => 8, mins => 24 + working_day % 23) end,
      42350 - working_day * 87,
      case when working_day = 0 then 42386 else 42350 - (working_day - 1) * 87 end,
      record_time
    ) returning id into demo_shift;

    if working_day < 2 then
      insert into public.movements (user_id, shift_id, vehicle_id, type, amount, source_id, source_label,
                                   income_type_id, subtype_label, note, occurred_at, created_at)
      select demo_user, demo_shift, case when c.vehicle_cost then demo_vehicle end, m.type, m.amount, c.id, m.source,
             t.id, m.subtype, m.note, dates.occurred, dates.occurred
      from (values
        (0, '10:32', 'income', 28000, 'DiDi', 'Viaje', ''),
        (0, '09:15', 'expense', 20000, 'Combustible', '', 'Tanqueo'),
        (0, '08:42', 'income', 32000, 'InDrive', 'Viaje', ''),
        (0, '08:10', 'income', 15000, 'Rappi', 'Bono', ''),
        (0, '13:30', 'expense', 8000, 'Alimentación', '', 'Almuerzo'),
        (0, '15:20', 'income', 25000, 'Uber', 'Viaje', ''),
        (0, '16:00', 'expense', 4500, 'Peajes', '', ''),
        (1, '14:10', 'income', 35000, 'DiDi', 'Viaje', ''),
        (1, '11:00', 'expense', 22000, 'Combustible', '', ''),
        (1, '10:00', 'income', 18000, 'Rappi', 'Viaje', '')
      ) as m(day_offset, clock, type, amount, source, subtype, note)
      join public.catalog_items c on c.user_id = demo_user and c.name = m.source
        and c.kind = case when m.type = 'income' then 'platform' else 'category' end
      left join public.catalog_items t on t.user_id = demo_user and t.name = m.subtype and t.kind = 'income_type'
      cross join lateral (
        select least(now(), (today - make_interval(days => m.day_offset) + m.clock::interval) at time zone 'America/Bogota') as occurred
      ) dates
      where m.day_offset = working_day;
    else
      insert into public.movements (user_id, shift_id, vehicle_id, type, amount, source_id, source_label,
                                   income_type_id, subtype_label, note, occurred_at, created_at)
      select demo_user, demo_shift, case when c.vehicle_cost then demo_vehicle end,
             case when sample.is_income then 'income' else 'expense' end,
             sample.amount, c.id, c.name, t.id, coalesce(t.name, ''), sample.note,
             record_time + sample.after_start, record_time + sample.after_start
      from (values
        (true, (array['InDrive','DiDi','Rappi','Uber'])[1 + working_day % 4], 83000 + (working_day * 7901) % 91000,
          'Viaje', 'Servicios del día', interval '6h'),
        (false, (array['Combustible','Alimentación','Mantenimiento','Plataformas','Otro','Peajes'])[1 + working_day % 6],
          10000 + (working_day * 3301) % 35000, '', '', interval '3h')
      ) as sample(is_income, source, amount, subtype, note, after_start)
      join public.catalog_items c on c.user_id = demo_user and c.name = sample.source
        and c.kind = case when sample.is_income then 'platform' else 'category' end
      left join public.catalog_items t on t.user_id = demo_user and t.name = sample.subtype and t.kind = 'income_type';
    end if;
  end loop;
end;
$$;

revoke all on function public.jornada_seed_demo(uuid) from public, anon, authenticated;
grant execute on function public.jornada_seed_demo(uuid) to service_role;

commit;
