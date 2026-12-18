-- Run AFTER creating your organiser account in Supabase Authentication > Users.
-- Replace the email below with the organiser email you used in Supabase Auth.
-- Copy the returned event UUID into SANTA_EVENT_ID in .env.local / your hosting environment.

select id as organiser_auth_user_id
from auth.users
where lower(email) = lower('REPLACE-WITH-ORGANISER-EMAIL');

-- After running the query above, copy the UUID it returns and replace the UUID literal below.
insert into public.events (
  name, event_start, event_end, exchange_date, gift_budget, admin_user_id
) values (
  'SECRET SANTA IV · NORTH POLE NETWORK',
  '2026-12-18',
  '2026-12-31',
  '2026-12-31',
  '₹1,000 – ₹1,500',
  '00000000-0000-0000-0000-000000000000'::uuid -- REPLACE WITH organiser_auth_user_id
) returning id as SANTA_EVENT_ID;
