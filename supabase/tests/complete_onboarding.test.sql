-- complete_onboarding (the welcome in one transaction), checked against a
-- schema built from the migrations (`supabase test db`, run by CI). From the
-- Fatty 3 QA rounds R5 and R6. Each check raises on a mismatch, which fails
-- the file; the one pass at the end says they all held. Everything runs in
-- one transaction that's rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

create temp table w_fixture (user_a uuid, user_b uuid);
grant select on w_fixture to authenticated;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values (user_a, user_a::text || '@w.invalid'), (user_b, user_b::text || '@w.invalid');
  -- B already has a profile row (made at sign-in, say), not yet welcomed.
  insert into public.profile (user_id, display_name) values (user_b, 'From sign-in');
  insert into w_fixture values (user_a, user_b);
end;
$$;

-- Nobody signed out can call it.
do $$
begin
  if has_function_privilege('anon', 'public.complete_onboarding(text, text, date, numeric, numeric, date)', 'execute') then
    raise exception 'anon can execute complete_onboarding';
  end if;
  if not has_function_privilege('authenticated', 'public.complete_onboarding(text, text, date, numeric, numeric, date)', 'execute') then
    raise exception 'authenticated cannot execute complete_onboarding';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', (select user_a from w_fixture), 'role', 'authenticated')::text, true);

do $$
declare
  me uuid := (select user_a from w_fixture);
  p public.profile;
  weights int;
begin
  -- A has no profile row yet: the welcome makes it, with its weigh-in.
  if not public.complete_onboarding('First form', 'female', date '1996-02-29', 170, 72.5, date '2026-12-16') then
    raise exception 'the first welcome did not claim';
  end if;
  select * into p from public.profile where user_id = me;
  if p.onboarded_at is null or p.display_name <> 'First form' or p.sex <> 'female'
     or p.birth_date <> date '1996-02-29' or p.birth_year <> 1996 or p.height_cm <> 170 then
    raise exception 'the first welcome wrote %', row_to_json(p);
  end if;

  -- A second form (stale, or a retry after a lost reply) changes nothing,
  -- its weigh-in included.
  if public.complete_onboarding('Stale form', null, null, null, 72.501, date '2026-12-16') then
    raise exception 'a second welcome claimed';
  end if;
  select * into p from public.profile where user_id = me;
  if p.display_name <> 'First form' then
    raise exception 'a second welcome changed the name to %', p.display_name;
  end if;
  select count(*) into weights from public.bodyweight_log where user_id = me;
  if weights <> 1 then
    raise exception 'expected one weigh-in, found %', weights;
  end if;
  if not exists (select 1 from public.bodyweight_log where user_id = me and weight_kg = 72.5) then
    raise exception 'the first weigh-in is missing';
  end if;
end;
$$;

select set_config('request.jwt.claims', jsonb_build_object('sub', (select user_b from w_fixture), 'role', 'authenticated')::text, true);

do $$
declare
  me uuid := (select user_b from w_fixture);
  p public.profile;
begin
  -- A weigh-in that fails takes the claim with it: B stays on the welcome.
  begin
    perform public.complete_onboarding('Too heavy', null, null, null, 100000, date '2026-12-16');
    raise exception 'expected the weigh-in to fail';
  exception when numeric_value_out_of_range then
    null;
  end;
  select * into p from public.profile where user_id = me;
  if p.onboarded_at is not null or p.display_name <> 'From sign-in' then
    raise exception 'a failed weigh-in left %', row_to_json(p);
  end if;
  if exists (select 1 from public.bodyweight_log where user_id = me) then
    raise exception 'a failed welcome left a weigh-in';
  end if;

  -- A weight without its day is refused, and changes nothing.
  begin
    perform public.complete_onboarding(null, null, null, null, 81, null);
    raise exception 'expected a weight without a date to be refused';
  exception when invalid_parameter_value then
    null;
  end;
  if (select onboarded_at from public.profile where user_id = me) is not null then
    raise exception 'a refused welcome was marked done';
  end if;

  -- The retry claims B's existing row; a detail left null stays as it was.
  -- Its weight is stored at the column's two places (80.004 -> 80.00).
  if not public.complete_onboarding(null, 'male', null, null, 80.004, date '2026-12-16') then
    raise exception 'the retry did not claim';
  end if;
  select * into p from public.profile where user_id = me;
  if p.onboarded_at is null or p.display_name <> 'From sign-in' or p.sex <> 'male' then
    raise exception 'the retry wrote %', row_to_json(p);
  end if;
end;
$$;

reset role;

-- Read as the owner: each lifter's calls touched only their own rows.
do $$
declare
  a uuid := (select user_a from w_fixture);
  b uuid := (select user_b from w_fixture);
begin
  if (select array_agg(weight_kg order by weight_kg) from public.bodyweight_log where user_id = a) is distinct from array[72.5]::numeric[] then
    raise exception 'A''s weigh-ins changed';
  end if;
  if (select array_agg(weight_kg order by weight_kg) from public.bodyweight_log where user_id = b) is distinct from array[80]::numeric[] then
    raise exception 'B''s weigh-ins are wrong';
  end if;
  if (select display_name from public.profile where user_id = a) is distinct from 'First form' then
    raise exception 'B''s calls changed A''s profile';
  end if;
end;
$$;

select pass('complete_onboarding commits the welcome and its weigh-in together, once');
select * from finish();
rollback;
