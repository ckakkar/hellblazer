-- Programs copied from the old starter programs still carried their old
-- names' first half (a fighting style or a clan, "Formless · Full-Body
-- 4-Day"). Keep the description, drop the old prefix. A rename normally
-- marks a starter copy as the lifter's own (program_authored); this one is
-- ours, so a copy that was untouched stays marked as a starter.
create temporary table _untouched_starters on commit drop as
  select id from public.program
  where from_preset
    and name ~ '^(Niko Style|Indestructible|Blast Core|Kaiwan Style|Fang of Metsudo|Formless|Hatsumi Aikido|Kure Clan) · ';

update public.program
set name = regexp_replace(name, '^(Niko Style|Indestructible|Blast Core|Kaiwan Style|Fang of Metsudo|Formless|Hatsumi Aikido|Kure Clan) · ', '')
where name ~ '^(Niko Style|Indestructible|Blast Core|Kaiwan Style|Fang of Metsudo|Formless|Hatsumi Aikido|Kure Clan) · ';

update public.program set from_preset = true
where id in (select id from _untouched_starters);
