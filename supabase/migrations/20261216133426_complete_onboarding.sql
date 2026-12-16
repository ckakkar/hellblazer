-- The welcome in one transaction (Fatty 3, QA F3-R5-02 and F3-R6-01).
--
-- Finishing the welcome writes two things: the profile's details with its
-- completion stamp (onboarded_at), and the lifter's first weigh-in. Written
-- as two requests from the app, every order left a gap when one request
-- died halfway: a weigh-in saved by a form that lost a race, or a welcome
-- marked done without the weigh-in whose reply was lost. Here both commit
-- together or not at all.
--
-- The claim is a conditional update (only while onboarded_at is null): of
-- two forms finishing at once, the second waits on the row lock, re-checks
-- the condition on the row the first committed, matches nothing, and
-- writes nothing (returns false). A retry after a lost reply finds the work
-- already committed and returns false too. Details left null stay as they
-- are: a welcome fills details in, it never clears one.
create or replace function public.complete_onboarding(
  p_display_name text default null,
  p_sex text default null,
  p_birth_date date default null,
  p_height_cm numeric default null,
  p_weight_kg numeric default null,
  p_weigh_date date default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- A weight needs its day: refused, never quietly dropped.
  if (p_weight_kg is null) <> (p_weigh_date is null) then
    raise exception 'a weigh-in needs both its weight and its date' using errcode = '22023';
  end if;

  insert into public.profile (user_id) values (v_user)
  on conflict (user_id) do nothing;

  update public.profile
     set display_name = coalesce(p_display_name, display_name),
         sex = coalesce(p_sex, sex),
         birth_date = coalesce(p_birth_date, birth_date),
         birth_year = coalesce(extract(year from p_birth_date)::int, birth_year),
         height_cm = coalesce(p_height_cm, height_cm),
         onboarded_at = now()
   where user_id = v_user
     and onboarded_at is null;
  if not found then
    return false;
  end if;

  -- Compared as the column stores it (two places), so 72.501 finds 72.50.
  if p_weight_kg is not null then
    insert into public.bodyweight_log (user_id, date, weight_kg)
    select v_user, p_weigh_date, round(p_weight_kg, 2)
    where not exists (
      select 1
        from public.bodyweight_log b
       where b.user_id = v_user
         and b.date = p_weigh_date
         and b.weight_kg = round(p_weight_kg, 2)
    );
  end if;

  return true;
end;
$$;

revoke all on function public.complete_onboarding(text, text, date, numeric, numeric, date) from public, anon;
grant execute on function public.complete_onboarding(text, text, date, numeric, numeric, date) to authenticated;
