begin;

create function public.momo_is_report_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.momo_report_admins a join auth.users u on u.id = a.user_id
    where a.user_id = auth.uid() and not coalesce(u.is_anonymous, false)
  );
$$;

revoke all on function public.momo_is_report_admin() from public, anon, authenticated;
grant execute on function public.momo_is_report_admin() to authenticated;

create or replace function public.momo_report_require_admin() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.momo_is_report_admin() then
    raise exception 'Report administrator required' using errcode = '42501';
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
