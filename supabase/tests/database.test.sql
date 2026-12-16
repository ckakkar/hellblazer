-- The database's own guarantees, checked against a schema built from the
-- migrations alone (`supabase test db`, run by CI): two lifters can't see or
-- touch each other's data, server-only columns and functions stay server-only,
-- and the transactional functions do what the app relies on. Everything runs
-- in one transaction that's rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(76);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');

select cmp_ok(
  (select count(*) from public.exercise where user_id is null)::int, '>=', 140,
  'the built-in exercise library is seeded'
);

-- Lifter A ------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select ok(
  public.load_preset('Test split', 4, current_date, '[
    {"name": "Upper", "dayLabel": "Day 1: Upper", "exercises": [
      {"name": "Barbell Bench Press", "sets": 3, "reps": "5"},
      {"name": "pendlay row", "sets": 3, "reps": "5"},
      {"name": "Not A Real Lift", "sets": 1, "reps": "1"}
    ]},
    {"name": "Lower", "dayLabel": "Day 2: Lower", "exercises": [
      {"name": "Barbell Back Squat", "sets": 3, "reps": "5"}
    ]}
  ]') is not null,
  'load_preset builds a program'
);
select is((select count(*) from public.program where is_active)::int, 1, 'with exactly one active program');
select set_config('test.program_a', (select id::text from public.program where is_active), true);
select is(
  (select count(*) from public.template_exercise)::int, 3,
  'preset lifts resolve by name, case-insensitively; unknown names are skipped'
);

select set_config('test.day', (select id::text from public.program_day order by position limit 1), true);
select set_config(
  'test.session',
  public.start_session(null, current_setting('test.day')::uuid, current_date, null)::text,
  true
);
select is(
  (select count(*) from public.session_exercise where session_id = current_setting('test.session')::uuid)::int, 2,
  'start_session copies the day''s exercises'
);
select is(
  (select title from public.session where id = current_setting('test.session')::uuid), 'Day 1: Upper',
  'and titles the session after the day'
);
select ok(
  (select program_id is not null from public.session where id = current_setting('test.session')::uuid),
  'a start from a program day counts toward the program'
);
select is(
  (select target_sets from public.session_exercise
   where session_id = current_setting('test.session')::uuid order by position limit 1),
  3,
  'and keeps the template''s targets with the session'
);
update public.template_exercise set target_sets = 9;
select is(
  (select max(target_sets) from public.session_exercise where session_id = current_setting('test.session')::uuid),
  3,
  'so editing the template afterwards doesn''t change them'
);
select is(
  public.start_session(null, current_setting('test.day')::uuid, current_date, null),
  current_setting('test.session')::uuid,
  'a start while a workout is under way returns that workout instead of opening another'
);

insert into public."set" (user_id, session_exercise_id, set_number, weight_kg, reps)
select '00000000-0000-0000-0000-00000000000a', id, 1, 100, 5
from public.session_exercise
where session_id = current_setting('test.session')::uuid
order by position
limit 1;

select is(
  (select program_day_id from public.session where id = current_setting('test.session')::uuid),
  current_setting('test.day')::uuid,
  'a start records the program day it was, so the week counts that day'
);
select is(
  (select planned_per_week from public.session where id = current_setting('test.session')::uuid)::int, 2,
  'and the program''s days a week then, so editing it later can''t rewrite the streak'
);

-- Moves still swap neighbours under the same parent lock as APPEND.
select set_config('test.move_te', (select id::text from public.template_exercise
  where template_id = (select template_id from public.program_day where id = current_setting('test.day')::uuid)
  order by position limit 1), true);
select public.move_template_exercise(current_setting('test.move_te')::uuid, 'down');
select is((select position from public.template_exercise where id = current_setting('test.move_te')::uuid), 1,
  'moving a template exercise down swaps it with the next neighbour');
select is((select count(distinct position) from public.template_exercise
  where template_id = (select template_id from public.program_day where id = current_setting('test.day')::uuid))::int, 2,
  'template exercise positions remain distinct');
select public.move_template_exercise(current_setting('test.move_te')::uuid, 'up');
select is((select position from public.template_exercise where id = current_setting('test.move_te')::uuid), 0,
  'moving the template exercise back restores its original position');
select public.move_program_day(current_setting('test.day')::uuid, 'down');
select is((select position from public.program_day where id = current_setting('test.day')::uuid), 1,
  'moving a program day down swaps it with the next neighbour');
select is((select count(distinct position) from public.program_day where program_id = current_setting('test.program_a')::uuid)::int, 2,
  'program day positions remain distinct');
select public.move_program_day(current_setting('test.day')::uuid, 'up');
select is((select position from public.program_day where id = current_setting('test.day')::uuid), 0,
  'moving the program day back restores its original position');

-- Hands-free sets: numbered after the last, and a retried id adds nothing.
select is(
  public.log_sets(jsonb_build_array(jsonb_build_object(
    'id', '00000000-0000-4000-8000-0000000000c1',
    'session_exercise_id', (select id from public.session_exercise
      where session_id = current_setting('test.session')::uuid order by position limit 1),
    'weight_kg', 100, 'reps', 5))) -> 0 ->> 'set_number',
  '2',
  'log_sets numbers a set after the ones already there'
);
select is(
  public.log_sets(jsonb_build_array(jsonb_build_object(
    'id', '00000000-0000-4000-8000-0000000000c1',
    'session_exercise_id', (select id from public.session_exercise
      where session_id = current_setting('test.session')::uuid order by position limit 1),
    'weight_kg', 100, 'reps', 5))) -> 0 ->> 'existed',
  'true',
  'and a retry with the same id logs nothing new'
);

-- An append (position -1) lands after the last exercise.
insert into public.session_exercise (user_id, session_id, exercise_id, position)
select '00000000-0000-0000-0000-00000000000a', current_setting('test.session')::uuid, exercise_id, -1
from public.session_exercise where session_id = current_setting('test.session')::uuid order by position limit 1;
select is(
  (select max(position) from public.session_exercise where session_id = current_setting('test.session')::uuid), 2,
  'an append takes the next position, worked out under a lock'
);

-- Recently deleted: a deleted workout comes back whole.
select set_config('test.trash', public.trash_session(current_setting('test.session')::uuid)::text, true);
select public.restore_session(current_setting('test.trash')::uuid);
select is(
  (select count(*) from public."set" st join public.session_exercise se on se.id = st.session_exercise_id
   where se.session_id = current_setting('test.session')::uuid)::int, 2,
  'a restored workout has its sets back'
);

-- Do it again, and keep it as a template: what was done, as it was done.
update public.session set finished_at = now() where id = current_setting('test.session')::uuid;
select set_config('test.again', public.repeat_session(current_setting('test.session')::uuid, current_date)::text, true);
select isnt(current_setting('test.again'), current_setting('test.session'), 'repeat_session starts a new workout');
select is(
  (select count(*) from public.session_exercise where session_id = current_setting('test.again')::uuid)::int, 1,
  'with only the exercises that were done'
);
select is(
  (select target_sets from public.session_exercise where session_id = current_setting('test.again')::uuid)::int, 2,
  'planned as many sets as were done'
);
select ok(
  (select program_day_id is null and program_id is null from public.session where id = current_setting('test.again')::uuid),
  'and off the program'
);
select is(
  public.repeat_session(current_setting('test.session')::uuid, current_date),
  current_setting('test.again')::uuid,
  'one workout at a time: another repeat returns the one under way'
);
select set_config('test.kept', public.template_from_session(current_setting('test.session')::uuid, ' Kept ')::text, true);
select is(
  (select name from public.workout_template where id = current_setting('test.kept')::uuid), 'Kept',
  'template_from_session makes a template'
);
select is(
  (select string_agg(target_sets::text || 'x' || coalesce(target_rep_range, '-'), ',') from public.template_exercise
   where template_id = current_setting('test.kept')::uuid),
  '2x5',
  'of what was done: its sets, in the workout''s reps'
);
delete from public.session where id = current_setting('test.again')::uuid;

insert into public.profile (user_id, display_name) values ('00000000-0000-0000-0000-00000000000a', 'A');
select set_config(
  'test.se',
  (select id::text from public.session_exercise where session_id = current_setting('test.session')::uuid order by position limit 1),
  true
);
insert into public.exercise (user_id, name, primary_muscle)
values ('00000000-0000-0000-0000-00000000000a', 'A''s own lift', 'chest');
select set_config(
  'test.custom',
  (select id::text from public.exercise where user_id = '00000000-0000-0000-0000-00000000000a'),
  true
);
select throws_ok(
  $$update public.profile set recap_sent_on = current_date$$, '42501', null,
  'the weekly recap''s stamp is written by the server only'
);
select throws_ok(
  $$select * from public.watch_last_performances('00000000-0000-0000-0000-00000000000a', '{}')$$, '42501', null,
  'the watch API''s service-role function is off limits to lifters'
);
select throws_ok(
  $$select public.start_watch_session()$$, '42501', null,
  'a lifter cannot call the watch start wrapper directly'
);
select lives_ok(
  $$update public.profile set weekly_recap = false$$,
  'a lifter can turn the Sunday recap off'
);
select throws_ok(
  $$update public.profile set recap_sent_on = current_date$$, '42501', null,
  'when the recap last went out is the cron''s to record'
);
select throws_ok(
  $$update public.template_exercise set rest_seconds = 5$$, '23514', null,
  'a rest is at least 15 seconds'
);

-- Lifter B ------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is((select count(*) from public.session)::int, 0, 'B sees none of A''s sessions');
select is((select count(*) from public."set")::int, 0, 'B sees none of A''s sets');
select is(
  (select count(*) from public.exercise_stats(null, '00000000-0000-0000-0000-00000000000a'))::int, 0,
  'B can''t read A''s lift stats by passing A''s id'
);
select is(
  (select count(*) from public.lift_trends('00000000-0000-0000-0000-00000000000a'))::int, 0,
  'nor A''s lift trends'
);
-- Even knowing A's ids, B can't hang rows off A's data: parents and
-- children must share an owner (composite foreign keys, exercise trigger).
select throws_ok(
  format(
    $$insert into public.session_exercise (user_id, session_id, exercise_id)
      values ('00000000-0000-0000-0000-00000000000b', %L, (select id from public.exercise where user_id is null limit 1))$$,
    current_setting('test.session')
  ),
  '23503', null,
  'B can''t add an exercise to A''s session'
);
select throws_ok(
  format(
    $$insert into public."set" (user_id, session_exercise_id, set_number, weight_kg, reps)
      values ('00000000-0000-0000-0000-00000000000b', %L, 1, 100, 5)$$,
    current_setting('test.se')
  ),
  '23503', null,
  'B can''t log a set under A''s exercise'
);
insert into public.workout_template (user_id, name) values ('00000000-0000-0000-0000-00000000000b', 'B day');
select set_config('test.program_b', public.create_program('B block', 4, current_date, '{}', true)::text, true);
select throws_ok(
  format('select public.set_active_program(%L, true, current_date)', current_setting('test.program_a')),
  'P0001', 'program not found',
  'activating A''s program as B is refused before touching B''s current program'
);
select throws_ok(
  $$select public.set_active_program('ffffffff-ffff-4fff-8fff-ffffffffffff', true, current_date)$$,
  'P0001', 'program not found',
  'a missing activation target is refused too'
);
select ok(
  (select is_active from public.program where id = current_setting('test.program_b')::uuid),
  'a refused activation keeps the caller''s current program active'
);
select throws_ok(
  format(
    $$insert into public.template_exercise (user_id, template_id, exercise_id)
      select '00000000-0000-0000-0000-00000000000b', id, %L from public.workout_template
      where user_id = '00000000-0000-0000-0000-00000000000b'$$,
    current_setting('test.custom')
  ),
  '23503', null,
  'B can''t use A''s custom exercise'
);
-- Tried here, checked below once A's row is visible again.
update public.session set title = 'mine now';
select public.move_template_exercise(current_setting('test.move_te')::uuid, 'down');
select public.move_program_day(current_setting('test.day')::uuid, 'down');
select throws_ok(
  format('select public.start_session(null, %L, null, null)', current_setting('test.day')), 'P0001', 'program day not found',
  'B can''t start a session from A''s program day'
);
select throws_ok(
  $$select public.start_session(null, null, null, '00000000-0000-0000-0000-00000000000a')$$, 'P0001', 'not allowed',
  'B can''t start a session as A'
);
select throws_ok(
  format('select public.repeat_session(%L)', current_setting('test.session')), 'P0001', 'session not found',
  'B can''t repeat A''s workout'
);
select throws_ok(
  format('select public.template_from_session(%L, %L)', current_setting('test.session'), 'Mine'), 'P0001', 'session not found',
  'nor keep it as a template'
);

-- Discarding, wiping and push endpoints are one transaction each (Fatty 3 A1).
select is(public.discard_session(current_setting('test.session')::uuid), 'gone', 'B can''t discard A''s workout');
insert into public.session (user_id, title, finished_at)
values ('00000000-0000-0000-0000-00000000000b', 'B empty', now());
select set_config('test.b_empty', (select id::text from public.session where title = 'B empty'), true);
select is(public.discard_session(current_setting('test.b_empty')::uuid), 'deleted', 'an empty workout is just deleted');
select is((select count(*) from public.session where id = current_setting('test.b_empty')::uuid)::int, 0, 'and is gone');
insert into public.session (user_id, title, finished_at)
values ('00000000-0000-0000-0000-00000000000b', 'B lifted', now());
select set_config('test.b_lifted', (select id::text from public.session where title = 'B lifted'), true);
insert into public.session_exercise (user_id, session_id, exercise_id, position)
values ('00000000-0000-0000-0000-00000000000b', current_setting('test.b_lifted')::uuid,
  (select id from public.exercise where user_id is null order by name limit 1), 0);
insert into public."set" (user_id, session_exercise_id, set_number, weight_kg, reps)
values ('00000000-0000-0000-0000-00000000000b',
  (select id from public.session_exercise where session_id = current_setting('test.b_lifted')::uuid), 1, 60, 5);
select is(public.discard_session(current_setting('test.b_lifted')::uuid), 'trashed', 'a workout with a set goes to Recently deleted');
select is((select count(*) from public.deleted_session where session_id = current_setting('test.b_lifted')::uuid)::int, 1,
  'and can come back from there');
select lives_ok($$select public.clear_history()$$, 'clear_history wipes in one go');
select is((select count(*) from public.session)::int, 0, 'no workouts left');
select is((select count(*) from public.deleted_session)::int, 0, 'and nothing in Recently deleted');
insert into public.workout_template (user_id, name, position) values ('00000000-0000-0000-0000-00000000000b', 'B next', -1);
insert into public.workout_template (user_id, name, position) values ('00000000-0000-0000-0000-00000000000b', 'B last', -1);
select is(
  (select string_agg(name, ',' order by position) from public.workout_template),
  'B day,B next,B last',
  'a template added at -1 goes after the last one'
);
select throws_ok(
  $$select public.claim_push_subscription('http://push.test/x', 'k', 'a')$$, 'P0001', 'invalid endpoint',
  'a push endpoint must be https'
);
select lives_ok(
  $$select public.claim_push_subscription('https://push.test/shared', 'k', 'a')$$,
  'B saves this browser''s push subscription'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select lives_ok(
  $$select public.claim_push_subscription('https://push.test/shared', 'k2', 'a2')$$,
  'then A signs in on the same browser and saves it'
);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*) from public.push_subscription where endpoint = 'https://push.test/shared')::int, 0,
  'the browser is off B''s account');

-- Signed out ----------------------------------------------------------------
set local role anon;
select throws_ok($$select public.start_watch_session()$$, '42501', null, 'anonymous callers cannot call the watch start wrapper');
select throws_ok($$select public.start_session()$$, '42501', null, 'anonymous callers can''t start sessions');
select throws_ok(
  format('select public.repeat_session(%L)', current_setting('test.session')), '42501', null,
  'or repeat one'
);

reset role;
select is((select position from public.template_exercise where id = current_setting('test.move_te')::uuid), 0,
  'B cannot move A''s template exercise');
select is((select position from public.program_day where id = current_setting('test.day')::uuid), 0,
  'B cannot move A''s program day');
select ok(
  (select is_active from public.program where id = current_setting('test.program_a')::uuid),
  'a refused activation never changes the other account''s program'
);
select is(
  (select title from public.session where id = current_setting('test.session')::uuid), 'Day 1: Upper',
  'B''s update didn''t touch A''s session'
);
select is(
  (select string_agg(user_id::text, ',') from public.push_subscription where endpoint = 'https://push.test/shared'),
  '00000000-0000-0000-0000-00000000000a',
  'and on A''s alone'
);

-- The service-role watch start shares the web start's lock. A phone start
-- that wins the lock cannot be relabelled as the watch's offline workout.
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select set_config('test.phone', public.start_session(null, null, current_date, '00000000-0000-0000-0000-00000000000a')::text, true);
select set_config('test.phone_at', (select created_at::text from public.session where id = current_setting('test.phone')::uuid), true);
select ok(
  public.start_watch_session(null, null, current_date - 2, '00000000-0000-0000-0000-00000000000a', now() - interval '2 days') is null,
  'an offline start conflicts with an existing live workout'
);
select is(
  (select created_at from public.session where id = current_setting('test.phone')::uuid), current_setting('test.phone_at')::timestamptz,
  'the phone workout keeps its own start time'
);
update public.session set finished_at = now() where id = current_setting('test.phone')::uuid;
select set_config('test.watch', public.start_watch_session(null, null, current_date - 2, '00000000-0000-0000-0000-00000000000a', now() - interval '2 days')::text, true);
select is(
  (select created_at from public.session where id = current_setting('test.watch')::uuid), now() - interval '2 days',
  'a fresh offline start keeps the watch clock atomically'
);
select is(
  public.start_watch_session(null, null, current_date - 2, '00000000-0000-0000-0000-00000000000a', now() - interval '2 days'), current_setting('test.watch')::uuid,
  'retrying a days-old offline start returns its original session'
);
select set_config('test.watch_b', public.start_watch_session(null, null, current_date - 2, '00000000-0000-0000-0000-00000000000b', now() - interval '2 days')::text, true);
select is(
  (select user_id from public.session where id = current_setting('test.watch_b')::uuid),
  '00000000-0000-0000-0000-00000000000b'::uuid,
  'a matching start time belonging to A is never handed to B'
);
select throws_ok(
  format('select public.start_watch_session(null, %L, current_date, %L)', current_setting('test.day'), '00000000-0000-0000-0000-00000000000b'),
  'P0001', 'program day not found',
  'the watch wrapper cannot start B on A''s program day'
);
reset role;

select * from finish();
rollback;
