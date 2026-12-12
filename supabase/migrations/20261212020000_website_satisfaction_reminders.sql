begin;

create table if not exists public.website_satisfaction_reminders (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last_shown_at timestamptz not null
);

alter table public.website_satisfaction_reminders enable row level security;
revoke all on public.website_satisfaction_reminders from public, anon, authenticated;

create or replace function public.maybe_show_website_satisfaction_reminder() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  shown_at timestamptz := now();
  due_before timestamptz := shown_at - interval '168 hours';
begin
  if owner_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;

  case public.workout_satisfaction_status()
    when 'completed' then return 'completed';
    when 'not_due' then return 'not_due';
    else null;
  end case;

  if exists (select 1 from public.website_satisfaction_reminders
    where user_id = owner_id and last_shown_at > due_before) or random() >= 0.25 then
    return 'skipped';
  end if;

  insert into public.website_satisfaction_reminders as reminder (user_id, last_shown_at)
  values (owner_id, shown_at)
  on conflict (user_id) do update set last_shown_at = excluded.last_shown_at
  where reminder.last_shown_at <= due_before;

  if found then return 'shown'; end if;
  return 'skipped';
end;
$$;

revoke all on function public.maybe_show_website_satisfaction_reminder() from public, anon;
grant execute on function public.maybe_show_website_satisfaction_reminder() to authenticated;

notify pgrst, 'reload schema';
commit;
