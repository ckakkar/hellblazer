-- level_sets (strength levels' read), checked against a schema built from the
-- migrations (`supabase test db`, run by CI). From the Fatty 3 levels gate
-- (B1, by QA): two lifters, one shared and one custom lift named alike, and
-- sets that must and mustn't count. Each check raises on a mismatch, which
-- fails the file; the one pass at the end says they all held. Everything
-- runs in one transaction that's rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

create temp table b1_fixture (user_a uuid, user_b uuid, training uuid, cutoff uuid, ties uuid, other uuid);
grant select on b1_fixture to authenticated, service_role;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  training uuid;
  cutoff uuid;
  outside_window uuid;
  ties uuid;
  other uuid;
  bench uuid;
  pull_up uuid;
  custom_bench uuid;
  bench_row uuid;
  pull_row uuid;
  custom_row uuid;
  cutoff_row uuid;
  outside_row uuid;
  ties_row uuid;
  other_row uuid;
  tie_one uuid := gen_random_uuid();
  tie_two uuid := gen_random_uuid();
  later_one uuid := gen_random_uuid();
  later_two uuid := gen_random_uuid();
begin
  select e.id into strict bench from public.exercise e where e.user_id is null and e.name = 'Barbell Bench Press';
  select e.id into strict pull_up from public.exercise e where e.user_id is null and e.name = 'Weighted Pull-Up';
  insert into auth.users (id, email) values (user_a, user_a::text || '@b1.invalid'), (user_b, user_b::text || '@b1.invalid');
  insert into public.exercise (user_id, name, primary_muscle, equipment)
    values (user_a, 'Barbell Bench Press', 'chest', 'barbell') returning id into custom_bench;
  insert into public.session (user_id, date) values (user_a, '2026-01-10') returning id into training;
  insert into public.session (user_id, date) values (user_a, '2025-12-16') returning id into cutoff;
  insert into public.session (user_id, date) values (user_a, '2025-12-15') returning id into outside_window;
  insert into public.session (user_id, date) values (user_a, '2026-02-01') returning id into ties;
  insert into public.session (user_id, date) values (user_b, '2026-01-10') returning id into other;

  insert into public.session_exercise (user_id, session_id, exercise_id) values (user_a, training, bench) returning id into bench_row;
  insert into public.session_exercise (user_id, session_id, exercise_id) values (user_a, training, pull_up) returning id into pull_row;
  insert into public.session_exercise (user_id, session_id, exercise_id) values (user_a, training, custom_bench) returning id into custom_row;
  insert into public.session_exercise (user_id, session_id, exercise_id) values (user_a, cutoff, bench) returning id into cutoff_row;
  insert into public.session_exercise (user_id, session_id, exercise_id) values (user_a, outside_window, bench) returning id into outside_row;
  insert into public.session_exercise (user_id, session_id, exercise_id) values (user_a, ties, bench) returning id into ties_row;
  insert into public.session_exercise (user_id, session_id, exercise_id) values (user_b, other, bench) returning id into other_row;

  insert into public.bodyweight_log (id, user_id, date, weight_kg, created_at) values
    (least(tie_one, tie_two), user_a, '2026-01-10', 70, '2026-01-10 07:00:00+00'),
    (greatest(tie_one, tie_two), user_a, '2026-01-10', 71, '2026-01-10 07:00:00+00'),
    (gen_random_uuid(), user_a, '2026-01-10', 72, '2026-01-10 08:00:00+00'),
    (least(later_one, later_two), user_a, '2026-02-01', 80, '2026-02-01 08:00:00+00'),
    (greatest(later_one, later_two), user_a, '2026-02-01', 82, '2026-02-01 08:00:00+00');

  insert into public."set" (user_id, session_exercise_id, set_number, weight_kg, reps, is_warmup, is_completed, kind) values
    (user_a, bench_row, 1, 85, 12, false, true, null),
    (user_a, bench_row, 2, 100, 1, false, true, null),
    (user_a, bench_row, 3, 80, 20, false, true, null),
    (user_a, bench_row, 4, 130, 12, true, true, null),
    (user_a, bench_row, 5, 135, 12, false, false, null),
    (user_a, bench_row, 6, 140, 12, false, true, 'drop'),
    (user_a, bench_row, 7, 150, 12, false, true, 'rest_pause'),
    (user_a, pull_row, 1, 10, 1, false, true, null),
    (user_a, pull_row, 2, 0, 13, false, true, null),
    (user_a, custom_row, 1, 250, 5, false, true, null),
    (user_a, cutoff_row, 1, 40, 5, false, true, null),
    (user_a, outside_row, 1, 180, 5, false, true, null),
    (user_a, ties_row, 1, 60, 5, false, true, null),
    (user_b, other_row, 1, 75, 5, false, true, null);
  insert into pg_temp.b1_fixture values (user_a, user_b, training, cutoff, ties, other);
end $$;

do $$
declare
  rpc regprocedure := 'public.level_sets(text[],text[],date,uuid,uuid)'::regprocedure;
begin
  if has_function_privilege('anon', rpc, 'EXECUTE') then
    raise exception 'anon should have no EXECUTE';
  end if;
  if not has_function_privilege('authenticated', rpc, 'EXECUTE') then
    raise exception 'authenticated needs EXECUTE';
  end if;
  if not has_function_privilege('service_role', rpc, 'EXECUTE') then
    raise exception 'service_role needs EXECUTE (the widget and watch payloads)';
  end if;
  if not exists (select 1 from pg_proc p where p.oid = rpc and not p.prosecdef and 'search_path=""' = any(p.proconfig)) then
    raise exception 'Expected SECURITY INVOKER with empty search_path';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', user_a, 'role', 'authenticated')::text, true)
from pg_temp.b1_fixture;

do $$
declare
  names text[] := array['Barbell Bench Press', 'Weighted Pull-Up'];
  body_names text[] := array['Weighted Pull-Up'];
  f pg_temp.b1_fixture%rowtype;
  matched bigint;
begin
  select * into strict f from pg_temp.b1_fixture;
  select count(*) into matched from public.level_sets(names, body_names, '2025-12-16');
  if matched <> 4 then raise exception 'Expected four owned shared-lift/session rows, got %', matched; end if;

  if not exists (
    select 1 from public.level_sets(names, body_names, '2025-12-16') r
    where r.session_id = f.training and r.exercise_name = 'Barbell Bench Press'
      and r.weight_kg = 85 and r.reps = 12 and r.bodyweight_kg = 72
  ) then raise exception 'Bench order, set exclusions, or same-day latest weigh-in differs'; end if;

  if not exists (
    select 1 from public.level_sets(names, body_names, '2025-12-16') r
    where r.session_id = f.training and r.exercise_name = 'Weighted Pull-Up'
      and r.weight_kg = 0 and r.reps = 13 and r.bodyweight_kg = 72
  ) then raise exception 'Bodyweight plus load must win ranking while preserving logged reps'; end if;

  if not exists (
    select 1 from public.level_sets(names, body_names, '2025-12-16') r
    where r.session_id = f.cutoff and r.bodyweight_kg = 70
  ) then raise exception 'Cutoff day or first-later weigh-in tie differs'; end if;

  if not exists (
    select 1 from public.level_sets(names, body_names, '2025-12-16') r
    where r.session_id = f.ties and r.bodyweight_kg = 82
  ) then raise exception 'Latest weigh-in id tie differs'; end if;

  if (select count(*) from public.level_sets(names, body_names, '2025-12-16', f.training)) <> 2 then
    raise exception 'Excluding a session must remove its two rows';
  end if;
  if exists (
    select 1 from public.level_sets(names, body_names, '2025-12-16') r
    group by r.exercise_id, r.session_id having count(*) > 1
  ) then raise exception 'Paging order must be unique'; end if;
  -- A signed-in caller naming another lifter still reads only their own.
  if exists (
    select 1 from public.level_sets(names, body_names, '2025-12-16', null, f.user_b) r
    where r.session_id = f.other
  ) or (select count(*) from public.level_sets(names, body_names, '2025-12-16', null, f.user_b)) <> 4 then
    raise exception 'p_user must not widen a signed-in caller''s read';
  end if;
end $$;

select set_config('request.jwt.claims', jsonb_build_object('sub', user_b, 'role', 'authenticated')::text, true)
from pg_temp.b1_fixture;

do $$
declare
  result record;
begin
  select * into strict result from public.level_sets(array['Barbell Bench Press'], array[]::text[], '2025-12-16');
  if result.session_id <> (select other from pg_temp.b1_fixture) or result.bodyweight_kg is not null then
    raise exception 'Account B should see its session and no weigh-in';
  end if;
  raise notice 'level_sets owner scope, ACL, exclusions, date, picks, weights and paging verified';
end $$;

-- The service role (no signed-in user) reads the lifter it names, and only them.
reset role;
set local role service_role;
select set_config('request.jwt.claims', jsonb_build_object('role', 'service_role')::text, true);
do $$
declare
  f pg_temp.b1_fixture%rowtype;
begin
  select * into strict f from pg_temp.b1_fixture;
  if (select count(*) from public.level_sets(array['Barbell Bench Press', 'Weighted Pull-Up'], array['Weighted Pull-Up'], '2025-12-16', null, f.user_a)) <> 4 then
    raise exception 'The service role should read the named lifter''s four rows';
  end if;
  if exists (
    select 1 from public.level_sets(array['Barbell Bench Press'], array[]::text[], '2025-12-16', null, f.user_a) r
    where r.session_id = f.other
  ) then raise exception 'The service role read another lifter''s session'; end if;
  if exists (select 1 from public.level_sets(array['Barbell Bench Press'], array[]::text[], '2025-12-16')) then
    raise exception 'With no user and no p_user, nothing comes back';
  end if;
end $$;

reset role;
select pass(
  'level_sets: owner scope, grants, exclusions, the 12-rep cap, whole-load picks, the date cutoff, '
  || 'weigh-in ties, the excluded session and a unique paging order'
);
select * from finish();
rollback;
