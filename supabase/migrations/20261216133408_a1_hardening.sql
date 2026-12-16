-- Fatty 3 audit (A1): edits that changed several rows in steps, or checked
-- and then acted in two requests, now happen in one transaction each.

-- ── A workout's sets can't slip past its deletion (F3-A1-05) ───────────────
-- trash_session read the workout's sets and then deleted it, and a set saved
-- on another device in between went with it, kept nowhere. It now locks the
-- workout's exercises and sets first: a set being saved holds a key-share
-- lock on its exercise, so the trash waits for it and keeps it, and one
-- saved after waits for the trash and then finds its exercise gone.
create or replace function public.trash_session(p_session uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text;
  v_date date;
  v_sets integer;
  v_payload jsonb;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not signed in';
  end if;
  select s.title, s.date into v_title, v_date
  from public.session s
  where s.id = p_session and s.user_id = v_user
  for update;
  if not found then
    raise exception 'session not found';
  end if;
  perform 1 from public.session_exercise se where se.session_id = p_session for update;
  perform 1
  from public."set" st
  join public.session_exercise se on se.id = st.session_exercise_id
  where se.session_id = p_session
  for update of st;

  select jsonb_build_object(
    'session', (select to_jsonb(s) from public.session s where s.id = p_session),
    'exercises', coalesce((
      select jsonb_agg(to_jsonb(se) order by se.position)
      from public.session_exercise se where se.session_id = p_session
    ), '[]'::jsonb),
    'sets', coalesce((
      select jsonb_agg(to_jsonb(st) order by st.set_number)
      from public."set" st
      join public.session_exercise se on se.id = st.session_exercise_id
      where se.session_id = p_session
    ), '[]'::jsonb)
  ) into v_payload;
  select count(*) into v_sets
  from public."set" st
  join public.session_exercise se on se.id = st.session_exercise_id
  where se.session_id = p_session and not st.is_warmup;

  insert into public.deleted_session (user_id, session_id, title, session_date, working_sets, payload)
  values (v_user, p_session, v_title, v_date, v_sets, v_payload)
  returning id into v_id;
  delete from public.session where id = p_session and user_id = v_user;
  -- Anything past its 30 days goes as the next one comes in.
  delete from public.deleted_session where user_id = v_user and deleted_at < now() - interval '30 days';
  return v_id;
end;
$$;

-- Discarding a workout: one with any set in it goes to Recently deleted, an
-- empty start just goes. The check and the delete were two requests, so a
-- set landing from another device between them was deleted with no way
-- back. Under the same locks as trash_session, the check sees every set
-- that made it in. 'trashed', 'deleted', or 'gone' (already deleted).
create function public.discard_session(p_session uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not signed in';
  end if;
  perform 1 from public.session s where s.id = p_session and s.user_id = v_user for update;
  if not found then
    return 'gone';
  end if;
  perform 1 from public.session_exercise se where se.session_id = p_session for update;
  if exists (
    select 1
    from public."set" st
    join public.session_exercise se on se.id = st.session_exercise_id
    where se.session_id = p_session
  ) then
    perform public.trash_session(p_session);
    return 'trashed';
  end if;
  delete from public.session where id = p_session and user_id = v_user;
  return 'deleted';
end;
$$;

-- ── Delete all history, all at once (F3-A1-04) ─────────────────────────────
-- Three deletes in three requests: one failing after the first left the
-- history gone and Recently deleted and the program's skips still there.
create function public.clear_history()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not signed in';
  end if;
  delete from public.session where user_id = v_user;
  delete from public.deleted_session where user_id = v_user;
  -- Skips go too, so the program's rotation starts clean with the history.
  delete from public.program_skip where user_id = v_user;
end;
$$;

-- ── A browser belongs to one account (F3-A1-11) ────────────────────────────
-- Saving a browser's push subscription took its endpoint off any other
-- account in a second request (with the service key), and when that one
-- failed both accounts' reminders kept arriving there. As claim_apns_device
-- does for an iPhone's token, the move is now one statement's worth of work
-- under a lock on the endpoint.
create function public.claim_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_timezone text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not signed in';
  end if;
  if p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~ '^https://' then
    raise exception 'invalid endpoint';
  end if;
  if length(coalesce(p_p256dh, '')) not between 1 and 500 or length(coalesce(p_auth, '')) not between 1 and 500 then
    raise exception 'invalid keys';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('push_endpoint:' || p_endpoint, 0));
  delete from public.push_subscription where endpoint = p_endpoint and user_id <> v_user;
  insert into public.push_subscription (user_id, endpoint, p256dh, auth, timezone, user_agent)
  values (v_user, p_endpoint, p_p256dh, p_auth, left(p_timezone, 64), left(p_user_agent, 500))
  on conflict (user_id, endpoint) do update
    set p256dh = excluded.p256dh,
        auth = excluded.auth,
        timezone = excluded.timezone,
        user_agent = excluded.user_agent;
end;
$$;

-- ── A new template goes after the last one (F3-A1-08) ──────────────────────
-- Creating a template read the last position and wrote one past it; a failed
-- read put it first. A template inserted with a negative position is now
-- placed after the lifter's last one under a lock, as exercises and days are.
create or replace function public.append_position()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.position >= 0 then
    return new;
  end if;
  if tg_table_name = 'session_exercise' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('session_exercise:' || new.session_id::text, 0));
    select coalesce(max(x.position), -1) + 1 into new.position
    from public.session_exercise x where x.session_id = new.session_id;
  elsif tg_table_name = 'template_exercise' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('template_exercise:' || new.template_id::text, 0));
    select coalesce(max(x.position), -1) + 1 into new.position
    from public.template_exercise x where x.template_id = new.template_id;
  elsif tg_table_name = 'workout_template' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('workout_template:' || new.user_id::text, 0));
    select coalesce(max(x.position), -1) + 1 into new.position
    from public.workout_template x where x.user_id = new.user_id;
  else
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('program_day:' || new.program_id::text, 0));
    select coalesce(max(x.position), -1) + 1 into new.position
    from public.program_day x where x.program_id = new.program_id;
  end if;
  return new;
end;
$$;

create trigger workout_template_append before insert on public.workout_template
  for each row execute function public.append_position();

revoke execute on function public.discard_session(uuid) from public, anon;
revoke execute on function public.clear_history() from public, anon;
revoke execute on function public.claim_push_subscription(text, text, text, text, text) from public, anon;
grant execute on function public.discard_session(uuid) to authenticated;
grant execute on function public.clear_history() to authenticated;
grant execute on function public.claim_push_subscription(text, text, text, text, text) to authenticated;

-- ── Deleting an account after Apple let go (F3-A1-02) ──────────────────────
-- Account deletion revokes Sign in with Apple first. If the delete after it
-- failed, a retry asked Apple to revoke a token it had already revoked. When
-- it was revoked is kept, so a retry goes straight to the delete; a new
-- sign-in's token clears it.
alter table public.apple_token add column revoked_at timestamptz;
