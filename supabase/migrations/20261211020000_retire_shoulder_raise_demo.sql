begin;

-- Retire the demo for older clients while keeping existing workout history.
update public.exercises
set is_active = false
where id = 'f8a536b6-cb19-4b50-b2f9-a0f868d8e273';

revoke execute on function public.save_shoulder_raise_demo(uuid, timestamptz, timestamptz, jsonb)
from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
