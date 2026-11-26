-- Weekly growth metrics for Touch Typer (Supabase project oqwnfhsfttcurxfwpjdp).
-- READ-ONLY, aggregates only: no emails, names or per-user rows.
-- Each query below is standalone; run any one in the Supabase SQL editor.
-- "Active" = distinct results.user_id using coalesce(datetime, created_at).
-- All results queries are bounded to <= now() because at least one row has a
-- future datetime (2027-12) that would otherwise create a phantom week.
-- Weeks are date_trunc('week') buckets (Monday start, UTC). The latest week is partial.

-- 1. Sanity totals (baseline 2026-11-26: 861 profiles, 162 ever saved a test, 36 active in 30d)
select
  (select count(*) from profiles) as profiles_total,
  (select count(distinct user_id) from results
     where coalesce(datetime, created_at) <= now()) as ever_saved_test,
  (select count(distinct user_id) from results
     where coalesce(datetime, created_at) between now() - interval '30 days' and now()) as active_30d;

-- 2. New signups per week and activation (saved a test within 7 days of signup)
select
  date_trunc('week', p.created_at)::date as week,
  count(*) as new_signups,
  count(*) filter (where exists (
    select 1 from results r
    where r.user_id = p.id
      and coalesce(r.datetime, r.created_at) >= p.created_at
      and coalesce(r.datetime, r.created_at) <  p.created_at + interval '7 days'
      and coalesce(r.datetime, r.created_at) <= now()
  )) as activated_7d,
  round(100.0 * count(*) filter (where exists (
    select 1 from results r
    where r.user_id = p.id
      and coalesce(r.datetime, r.created_at) >= p.created_at
      and coalesce(r.datetime, r.created_at) <  p.created_at + interval '7 days'
      and coalesce(r.datetime, r.created_at) <= now()
  )) / count(*), 1) as activation_pct
from profiles p
group by 1
order by 1 desc
limit 12;

-- 3. Signed-in weekly actives (distinct users with a saved test) and tests saved
select
  date_trunc('week', coalesce(datetime, created_at))::date as week,
  count(distinct user_id) as active_users,
  count(*) as tests_saved
from results
where coalesce(datetime, created_at) <= now()
group by 1
order by 1 desc
limit 12;

-- 4. PRIMARY premium measure: subscriptions snapshot right now (trials and active premium).
--    Stripe rows (billing_service 'STRIPE') appear only once web checkout traffic exists.
select billing_plan, billing_service, status, count(*) as subscriptions
from subscriptions
group by 1, 2, 3
order by 4 desc;

-- 5. Premium/trialing rows by week of last change (updated_at).
--    This approximates the week a user became (or last changed) premium. It is a proxy,
--    not an event log: any later edit to the row moves it to a newer week.
--    Use query 4 as the primary measure.
select
  date_trunc('week', updated_at)::date as week,
  count(*) filter (where status = 'trialing') as trialing,
  count(*) filter (where status = 'active') as active_premium
from subscriptions
where billing_plan = 'premium'
  and status in ('active', 'trialing')
  and updated_at <= now()
group by 1
order by 1 desc
limit 12;
