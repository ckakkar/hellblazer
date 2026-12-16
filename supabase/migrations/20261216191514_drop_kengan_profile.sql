-- Fatty 3: the Kengan layer leaves the database.
--
-- The rank ladder and its AI judge kept their state on the profile (the rank
-- and its reasons, the pending verdict, the evaluation clock), and King of
-- the Hill ranked lifters by ring name through leaderboard(). Strength
-- levels replace all of it and are worked out from the lifter's sets every
-- time (level_sets), never stored, so nothing reads or writes these any
-- more: the web from Fatty 3 on, the widgets' and the watch's payloads (built
-- by the server, with the rank as null since 3.0's web), and no function or
-- view depends on them.
--
-- Applied only after Fatty 3's web is live: the build before it reads these
-- columns. Dropping a column also drops the constraint and index on it; they
-- are named here anyway, so the migration says everything it removes.

drop function public.leaderboard();

drop index public.profile_username_lower_uidx;

alter table public.profile
  drop constraint profile_username_check,
  drop column tier,
  drop column tier_rationale,
  drop column tier_evaluated_at,
  drop column pending_tier,
  drop column pending_tier_id,
  drop column pending_tier_rationale,
  drop column evaluation_run_at,
  drop column evaluation_started_at,
  drop column username;
