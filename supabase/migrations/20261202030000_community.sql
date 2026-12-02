begin;

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users on delete cascade,
  body text not null default '' check (char_length(body) <= 500),
  workout jsonb,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  hidden_at timestamptz,
  check (body <> '' or workout is not null)
);
create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts on delete cascade,
  author_id uuid references auth.users on delete set null,
  parent_id uuid,
  body text not null check (char_length(body) <= 300),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  hidden_at timestamptz,
  deleted_at timestamptz,
  unique (post_id, id),
  foreign key (post_id, parent_id) references public.community_comments (post_id, id) on delete cascade
);
create table public.community_post_likes (
  post_id uuid not null references public.community_posts on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (post_id, user_id)
);
create table public.community_comment_likes (
  comment_id uuid not null references public.community_comments on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (comment_id, user_id)
);
create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users on delete cascade,
  post_id uuid not null references public.community_posts on delete cascade,
  comment_id uuid,
  reason text not null check (char_length(reason) between 1 and 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key (post_id, comment_id) references public.community_comments (post_id, id) on delete cascade,
  unique nulls not distinct (reporter_id, post_id, comment_id)
);

create index community_feed_order on public.community_posts (created_at desc, id desc) where hidden_at is null;
create index community_thread_order on public.community_comments (post_id, parent_id, created_at, id);
create index community_reports_open on public.community_reports (created_at, id) where resolved_at is null;
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_post_likes enable row level security;
alter table public.community_comment_likes enable row level security;
alter table public.community_reports enable row level security;
revoke all on public.community_posts, public.community_comments, public.community_post_likes,
  public.community_comment_likes, public.community_reports from public, anon, authenticated;

-- All member operations use the authenticated identity inside the RPC.
create function public.community_member() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from auth.users u where u.id = auth.uid() and not coalesce(u.is_anonymous, false)) then
    raise exception 'Community membership required' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

create function public.community_author(p_author uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'name', coalesce(nullif(btrim(p.display_name), ''), 'สมาชิก Momo Fitt'),
    'avatar', case when coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture')
      like 'https://lh3.googleusercontent.com/%'
      then coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture') end
  )
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = p_author;
$$;

create function public.community_workout(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := public.community_member();
  result jsonb;
begin
  select jsonb_build_object(
    'name', case when flags.routine then 'ชุดบริหารมณีเวช' else coalesce(entries.name, 'ผลการฝึก') end,
    'score', s.overall_score,
    'unit', case when flags.routine then '%' else ' pt' end,
    'duration_ms', case when flags.routine then entries.duration_ms
      else floor(extract(epoch from s.ended_at - s.started_at) * 1000) end
  ) into result
  from public.workout_sessions s
  cross join lateral (select coalesce(s.scoring_version in ('maneevej-quality-v2', 'maneevej-completion-v1'), false) as routine) flags
  cross join lateral (
    select case when count(*) = 1 then max(e.name) end as name,
      case when count(*) = count(duration.ms) then sum(duration.ms) end as duration_ms
    from public.workout_exercises w join public.exercises e on e.id = w.exercise_id
    cross join lateral (select case when jsonb_typeof(w.evaluation_config_snapshot->'duration_ms') = 'number'
      then (w.evaluation_config_snapshot->>'duration_ms')::numeric end as ms) duration
    where w.session_id = s.id
  ) entries
  where s.id = p_session and s.user_id = viewer and s.status = 'completed' and s.ended_at is not null;
  if result is null then
    raise exception 'Completed workout unavailable' using errcode = '42501';
  end if;
  return result;
end;
$$;

create function public.community_feed(p_workout_only boolean, p_post uuid, p_before timestamptz, p_before_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare viewer uuid := public.community_member();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'body', p.body, 'workout', p.workout, 'created_at', p.created_at, 'edited_at', p.edited_at,
      'author', public.community_author(p.author_id), 'own', p.author_id = viewer,
      'likes', (select count(*) from public.community_post_likes l where l.post_id = p.id),
      'liked', exists (select 1 from public.community_post_likes l where l.post_id = p.id and l.user_id = viewer),
      'comments', (select count(*) from public.community_comments c
        left join public.community_comments parent on parent.id = c.parent_id
        where c.post_id = p.id and c.hidden_at is null and c.deleted_at is null and parent.hidden_at is null
          and c.author_id is not null)
    ) order by p.created_at desc, p.id desc)
    from (
      select * from public.community_posts
      where hidden_at is null and (p_post is null or id = p_post)
        and (not coalesce(p_workout_only, false) or workout is not null)
        and (p_before is null or (created_at, id) < (p_before, p_before_id))
      order by created_at desc, id desc limit 16
    ) p
  ), '[]'::jsonb);
end;
$$;

create function public.community_thread(p_post uuid, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare viewer uuid := public.community_member();
begin
  return coalesce((
    with roots as (
      select c.id
      from public.community_comments c join public.community_posts p on p.id = c.post_id
      where c.post_id = p_post and p.hidden_at is null and c.parent_id is null and c.hidden_at is null
        and ((c.deleted_at is null and c.author_id is not null) or exists (
          select 1 from public.community_comments child
          where child.parent_id = c.id and child.hidden_at is null and child.deleted_at is null and child.author_id is not null
        ))
      order by c.created_at, c.id limit 16 offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'parent_id', c.parent_id, 'body', case when visibility.removed then null else c.body end,
      'author', case when visibility.removed then null else public.community_author(c.author_id) end,
      'own', not visibility.removed and c.author_id = viewer, 'created_at', c.created_at, 'edited_at', c.edited_at,
      'likes', case when visibility.removed then 0 else (select count(*) from public.community_comment_likes l where l.comment_id = c.id) end,
      'liked', not visibility.removed and exists (select 1 from public.community_comment_likes l where l.comment_id = c.id and l.user_id = viewer)
    ) order by c.created_at, c.id)
    from public.community_comments c
    cross join lateral (select c.deleted_at is not null or c.author_id is null as removed) visibility
    where c.hidden_at is null and (c.id in (select id from roots)
      or (not visibility.removed and c.parent_id in (select id from roots)))
  ), '[]'::jsonb);
end;
$$;

create function public.community_publish(p_body text, p_session uuid, p_request uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := public.community_member();
  result jsonb;
  saved uuid;
begin
  if p_session is not null then result := public.community_workout(p_session); end if;
  insert into public.community_posts (id, author_id, body, workout)
    values (p_request, viewer, btrim(coalesce(p_body, '')), result)
    on conflict (id) do nothing returning id into saved;
  if saved is null and not exists (select 1 from public.community_posts where id = p_request and author_id = viewer) then
    raise exception 'Post unavailable' using errcode = '42501';
  end if;
  return p_request;
end;
$$;

create function public.community_action(p_post uuid, p_comment uuid, p_action text, p_body text, p_liked boolean, p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := public.community_member();
  post public.community_posts%rowtype;
  comment public.community_comments%rowtype;
  body_text text := btrim(coalesce(p_body, ''));
begin
  select * into post from public.community_posts where id = p_post and hidden_at is null for update;
  if not found then raise exception 'Post unavailable' using errcode = '42501'; end if;
  if p_comment is not null then
    select c.* into comment from public.community_comments c
      left join public.community_comments parent on parent.id = c.parent_id
      where c.id = p_comment and c.post_id = p_post and c.hidden_at is null and c.deleted_at is null
        and c.author_id is not null and parent.hidden_at is null for update of c;
    if not found then raise exception 'Comment unavailable' using errcode = '42501'; end if;
  end if;

  case p_action
    when 'edit' then
      if p_comment is null and post.author_id = viewer then
        update public.community_posts set body = body_text, edited_at = now() where id = p_post;
      elsif p_comment is not null and comment.author_id = viewer and body_text <> '' then
        update public.community_comments set body = body_text, edited_at = now() where id = p_comment;
      else raise exception 'Edit unavailable' using errcode = '42501';
      end if;
    when 'delete' then
      if p_comment is null and post.author_id = viewer then
        delete from public.community_posts where id = p_post;
      elsif p_comment is not null and comment.author_id = viewer then
        update public.community_comments set body = '', deleted_at = now() where id = p_comment;
        delete from public.community_comment_likes where comment_id = p_comment;
      else raise exception 'Delete unavailable' using errcode = '42501';
      end if;
    when 'comment' then
      if body_text = '' or (p_comment is not null and comment.parent_id is not null) then
        raise exception 'Invalid comment' using errcode = '22023';
      end if;
      insert into public.community_comments (id, post_id, author_id, parent_id, body)
        values (p_request, p_post, viewer, p_comment, body_text)
        on conflict (id) do nothing;
    when 'like' then
      if p_comment is null then
        if p_liked then insert into public.community_post_likes values (p_post, viewer) on conflict do nothing;
        else delete from public.community_post_likes where post_id = p_post and user_id = viewer; end if;
      else
        if p_liked then insert into public.community_comment_likes values (p_comment, viewer) on conflict do nothing;
        else delete from public.community_comment_likes where comment_id = p_comment and user_id = viewer; end if;
      end if;
    when 'report' then
      insert into public.community_reports (reporter_id, post_id, comment_id, reason)
        values (viewer, p_post, p_comment, body_text) on conflict do nothing;
    else raise exception 'Invalid action' using errcode = '22023';
  end case;
end;
$$;

create function public.community_admin_reports() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.momo_report_require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'body',
      case when c.id is null then p.body else c.body end, 'comment', c.id is not null,
      'workout', case when c.id is null then p.workout end) order by r.created_at, r.id)
    from (select * from public.community_reports where resolved_at is null order by created_at, id limit 25) r
    join public.community_posts p on p.id = r.post_id left join public.community_comments c on c.id = r.comment_id
  ), '[]'::jsonb);
end;
$$;

create function public.community_admin_resolve(p_report uuid, p_hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare report public.community_reports%rowtype;
begin
  perform public.momo_report_require_admin();
  select * into report from public.community_reports where id = p_report and resolved_at is null;
  if not found then return; end if;
  -- Lock in the same order as member changes.
  perform 1 from public.community_posts where id = report.post_id for update;
  if not found then return; end if;
  perform 1 from public.community_reports where id = p_report and resolved_at is null;
  if not found then return; end if;
  if p_hide then
    if report.comment_id is null then
      update public.community_posts set hidden_at = now() where id = report.post_id;
    else
      update public.community_comments set hidden_at = now() where id = report.comment_id;
    end if;
  end if;
  update public.community_reports r set resolved_at = now() where r.resolved_at is null and (
    r.id = p_report or (p_hide and r.post_id = report.post_id and
      (report.comment_id is null or r.comment_id = report.comment_id or exists (
        select 1 from public.community_comments c where c.id = r.comment_id and c.parent_id = report.comment_id
      )))
  );
end;
$$;

revoke all on function public.community_member(), public.community_author(uuid), public.community_workout(uuid),
  public.community_feed(boolean, uuid, timestamptz, uuid), public.community_thread(uuid, integer),
  public.community_publish(text, uuid, uuid), public.community_action(uuid, uuid, text, text, boolean, uuid),
  public.community_admin_reports(), public.community_admin_resolve(uuid, boolean) from public, anon, authenticated;
grant execute on function public.community_workout(uuid), public.community_feed(boolean, uuid, timestamptz, uuid),
  public.community_thread(uuid, integer), public.community_publish(text, uuid, uuid),
  public.community_action(uuid, uuid, text, text, boolean, uuid), public.community_admin_reports(),
  public.community_admin_resolve(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
