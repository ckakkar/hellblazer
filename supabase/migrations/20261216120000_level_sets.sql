-- Strength levels (src/lib/strength-levels.ts) are worked out from the
-- lifter's sets each time, never stored. This reads what they need: for
-- each lift that has a level (named by the app, from the shared library
-- only, never a custom exercise of the same name), the best straight
-- working set of each session since a date, with the lifter's bodyweight
-- on that day.
--
-- - Straight work only: warm-ups, drop and rest-pause sets don't count, and
--   neither does an unfinished set (v_working_set is completed, non-warm-up).
-- - "Best" is the levels' own estimate: Epley with reps above 12 counted as
--   12, on bodyweight plus the added weight for pull-ups and dips (the app
--   names those in p_body_names).
-- - Bodyweight on the day: the latest weigh-in on or before it, else the
--   first one after; null when the lifter has never logged one.
-- - One row per lift per session keeps a year of training well inside one
--   response; callers still page (order by exercise_id, session_id).
--
-- Security invoker: RLS on the tables under v_working_set and on
-- bodyweight_log applies, and auth.uid() scopes it to the caller. p_user is
-- for the service role only (the widgets' and the watch's payloads, built
-- without a signed-in user), as in lift_trends: a signed-in caller's own id
-- always wins over it.
create or replace function public.level_sets(
  p_names text[],
  p_body_names text[],
  p_since date,
  p_exclude_session uuid default null,
  p_user uuid default null
)
returns table (
  exercise_id uuid,
  exercise_name text,
  session_id uuid,
  session_date date,
  weight_kg numeric,
  reps integer,
  bodyweight_kg numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with ws as (
    select w.exercise_id, w.exercise_name, w.session_id, w.session_date,
           w.weight_kg, w.reps, w.set_id,
           coalesce(
             (select b.weight_kg from public.bodyweight_log b
               where b.user_id = w.user_id and b.date <= w.session_date
               order by b.date desc, b.created_at desc, b.id desc
               limit 1),
             (select b.weight_kg from public.bodyweight_log b
               where b.user_id = w.user_id and b.date > w.session_date
               order by b.date, b.created_at, b.id
               limit 1)
           ) as bodyweight_kg
    from public.v_working_set w
    join public.exercise e on e.id = w.exercise_id
    where w.user_id = coalesce((select auth.uid()), p_user)
      and e.user_id is null
      and w.exercise_name = any(p_names)
      and w.session_date >= p_since
      and w.reps >= 1
      and (w.kind is null or w.kind not in ('drop', 'rest_pause'))
      and (p_exclude_session is null or w.session_id <> p_exclude_session)
  )
  select distinct on (ws.exercise_id, ws.session_id)
         ws.exercise_id, ws.exercise_name, ws.session_id, ws.session_date,
         ws.weight_kg, ws.reps, ws.bodyweight_kg
  from ws
  order by ws.exercise_id, ws.session_id,
           (case when ws.exercise_name = any(p_body_names)
                 then coalesce(ws.bodyweight_kg, 0) + ws.weight_kg
                 else ws.weight_kg end)
             * (1 + least(ws.reps, 12)::numeric / 30) desc,
           ws.weight_kg desc,
           ws.set_id;
$$;

revoke execute on function public.level_sets(text[], text[], date, uuid, uuid) from public, anon;
grant execute on function public.level_sets(text[], text[], date, uuid, uuid) to authenticated, service_role;
