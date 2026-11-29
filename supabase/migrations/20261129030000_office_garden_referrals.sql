begin;

create table public.office_referral_codes (
  inviter_id uuid primary key references auth.users(id) on delete cascade,
  code uuid not null unique default gen_random_uuid()
);
create table public.office_referral_visits (
  token uuid primary key default gen_random_uuid(),
  code uuid not null references public.office_referral_codes(code) on delete cascade,
  opened_at timestamptz not null default now()
);
create index office_referral_visits_code_idx on public.office_referral_visits(code);
create table public.office_referrals (
  invitee_id uuid primary key references auth.users(id) on delete cascade,
  inviter_id uuid not null references auth.users(id) on delete cascade,
  token uuid not null unique references public.office_referral_visits(token) on delete cascade,
  rewarded_at timestamptz,
  check (invitee_id <> inviter_id)
);
create index office_referrals_inviter_idx on public.office_referrals(inviter_id);

alter table public.office_referral_codes enable row level security;
alter table public.office_referral_visits enable row level security;
alter table public.office_referrals enable row level security;
revoke all on public.office_referral_codes, public.office_referral_visits, public.office_referrals from public, anon, authenticated;

create function public.office_referral_info() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Sign-in required' using errcode = '42501'; end if;
  insert into public.office_referral_codes (inviter_id) values (owner_id) on conflict (inviter_id) do nothing;
  return jsonb_build_object(
    'code', (select code from public.office_referral_codes where inviter_id = owner_id),
    'rewarded', (select count(*) from public.office_referrals where inviter_id = owner_id and rewarded_at is not null)
  );
end;
$$;

create function public.office_referral_begin(p_code uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  invite_token uuid;
begin
  insert into public.office_referral_visits (code)
    select code from public.office_referral_codes where code = p_code
    returning token into invite_token;
  return invite_token;
end;
$$;

-- Called with the same transaction lock from attribution and from saved workouts.
create function public.office_referral_reward(p_invitee uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  recipient uuid;
begin
  update public.office_referrals
  set rewarded_at = now()
  where invitee_id = p_invitee and rewarded_at is null
  returning inviter_id into recipient;
  if recipient is not null then
    insert into public.office_gardens as garden (user_id, fertilizer)
    values (recipient, 10)
    on conflict (user_id) do update set fertilizer = garden.fertilizer + excluded.fertilizer;
  end if;
end;
$$;

create function public.office_referral_accept(p_token uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Sign-in required' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 291103));
  insert into public.office_referrals (invitee_id, inviter_id, token)
  select owner_id, codes.inviter_id, visit.token
  from public.office_referral_visits as visit
  join public.office_referral_codes as codes using (code)
  join auth.users as invitee on invitee.id = owner_id
  where visit.token = p_token and codes.inviter_id <> owner_id
    and visit.opened_at <= invitee.created_at
    and invitee.created_at <= visit.opened_at + interval '7 days'
    and now() <= visit.opened_at + interval '7 days'
  on conflict do nothing;
  if not exists (select 1 from public.office_referrals where invitee_id = owner_id and token = p_token) then
    return false;
  end if;
  if exists (select 1 from public.workout_sessions where user_id = owner_id and status = 'completed'
    and total_reps > 0 and scoring_version in ('shoulder-raise-demo-v1', 'maneevej-completion-v1', 'maneevej-quality-v2')) then
    perform public.office_referral_reward(owner_id);
  end if;
  return true;
end;
$$;

create function public.office_referral_reward_workout() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.user_id = auth.uid() and new.status = 'completed' and new.total_reps > 0
    and new.scoring_version in ('shoulder-raise-demo-v1', 'maneevej-completion-v1', 'maneevej-quality-v2') then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 291103));
    perform public.office_referral_reward(new.user_id);
  end if;
  return new;
end;
$$;

create trigger office_referral_reward_saved_workout after insert on public.workout_sessions
for each row execute function public.office_referral_reward_workout();

revoke all on function public.office_referral_info(), public.office_referral_begin(uuid),
  public.office_referral_accept(uuid), public.office_referral_reward(uuid), public.office_referral_reward_workout()
  from public, anon, authenticated;
grant execute on function public.office_referral_info(), public.office_referral_accept(uuid) to authenticated;
grant execute on function public.office_referral_begin(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
