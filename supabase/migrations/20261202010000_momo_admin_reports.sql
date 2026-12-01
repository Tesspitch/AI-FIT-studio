begin;

create table public.momo_report_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.momo_report_admins enable row level security;
revoke all on public.momo_report_admins from public, anon, authenticated;

create function public.momo_report_require_admin() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.momo_report_admins a join auth.users u on u.id = a.user_id
    where a.user_id = auth.uid() and not coalesce(u.is_anonymous, false)) then
    raise exception 'Report administrator required' using errcode = '42501';
  end if;
end;
$$;

create function public.momo_admin_users(p_search text, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  search text := lower(left(btrim(coalesce(p_search, '')), 100));
begin
  perform public.momo_report_require_admin();
  return (
    select coalesce(jsonb_agg(to_jsonb(entries) order by entries.created_at desc, entries.id), '[]'::jsonb)
    from (
      select u.id, u.created_at, p.display_name, identity.email, identity.username,
        exists (select 1 from public.first_login_screenings s where s.user_id = u.id) as screened,
        exists (select 1 from public.workout_sessions w where w.user_id = u.id and w.status = 'completed') as trained,
        exists (select 1 from public.workout_satisfaction_surveys s where s.user_id = u.id) as surveyed
      from auth.users u left join public.profiles p on p.id = u.id
      cross join lateral (select case when u.email not like '%@users.office-reset.invalid' then u.email end as email,
        u.raw_app_meta_data ->> 'office_reset_username' as username) identity
      where not coalesce(u.is_anonymous, false)
        and (search = '' or strpos(lower(concat_ws(' ', p.display_name, identity.email, identity.username)), search) > 0)
      order by u.created_at desc, u.id limit 26 offset greatest(p_offset, 0)
    ) entries
  );
end;
$$;

create function public.momo_admin_user_report(p_user_id uuid, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.momo_report_require_admin();
  return (
    select jsonb_build_object(
      'profile', jsonb_build_object('display_name', p.display_name, 'age', p.age, 'gender', p.gender,
        'height_cm', p.height_cm, 'weight_kg', p.weight_kg),
      'screening', (select to_jsonb(s) - 'user_id' from public.first_login_screenings s where s.user_id = u.id),
      'survey', (select to_jsonb(s) - 'user_id' from public.workout_satisfaction_surveys s where s.user_id = u.id),
      'workouts', (
        select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'started_at', w.started_at,
          'duration_seconds', coalesce(i.active_seconds, extract(epoch from w.ended_at - w.started_at)),
          'score', w.overall_score, 'exercises', i.exercises) order by w.started_at desc, w.id), '[]'::jsonb)
        from (
          select id, started_at, ended_at, overall_score from public.workout_sessions
          where user_id = p_user_id and status = 'completed'
          order by started_at desc, id limit 21 offset greatest(p_offset, 0)
        ) w
        cross join lateral (
          select coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'score', we.overall_score)
            order by we.evaluation_config_snapshot ->> 'position', e.name), '[]'::jsonb) as exercises,
            sum(case when jsonb_typeof(we.evaluation_config_snapshot -> 'duration_ms') = 'number'
              then (we.evaluation_config_snapshot ->> 'duration_ms')::numeric / 1000 end) as active_seconds
          from public.workout_exercises we join public.exercises e on we.exercise_id = e.id
          where we.session_id = w.id
        ) i
      )
    ) from auth.users u left join public.profiles p on p.id = u.id
    where u.id = p_user_id and not coalesce(u.is_anonymous, false)
  );
end;
$$;

revoke all on function public.momo_report_require_admin(), public.momo_admin_users(text, integer),
  public.momo_admin_user_report(uuid, integer) from public, anon, authenticated;
grant execute on function public.momo_admin_users(text, integer), public.momo_admin_user_report(uuid, integer) to authenticated;

notify pgrst, 'reload schema';
commit;
