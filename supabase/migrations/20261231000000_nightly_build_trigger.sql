-- Supabase triggers the nightly build (docs/adr/0006).

-- A night runs from one 03:00 SAST (01:00 UTC, all year) to the next.
create function nightly_build_night(at_time timestamptz) returns timestamptz
language sql immutable set search_path = public as $$
  select (date_trunc('day', (at_time at time zone 'UTC') - interval '1 hour') + interval '1 hour') at time zone 'UTC';
$$;

-- answer is GitHub's list of Build runs, or null if there was no usable one.
create function nightly_build_decision(at_time timestamptz, answer jsonb) returns text
language sql stable set search_path = public as $$
  select case
    when bool_or(conclusion = 'success') then 'done'
    when bool_or(status <> 'completed') then 'wait'
    when count(*) filter (where conclusion in ('failure', 'timed_out', 'startup_failure')) >= 3 then 'given up'
    else 'trigger'
  end
  from jsonb_to_recordset(
    case when jsonb_typeof(answer->'workflow_runs') = 'array' then answer->'workflow_runs' else '[]' end
  ) as runs(status text, conclusion text, head_branch text, created_at timestamptz)
  where head_branch = 'main' and created_at >= nightly_build_night(at_time);
$$;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- One row: the last night that got a successful build, and the status check awaiting its answer.
create table nightly_build (
  id           boolean primary key default true check (id),
  done_night   timestamptz,
  request_id   bigint,
  requested_at timestamptz
);
insert into nightly_build default values;

alter table nightly_build enable row level security;
revoke all on nightly_build from anon, authenticated;

-- Headers for GitHub's API, or null without the token, so that nothing is sent.
create function nightly_build_headers() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'Authorization', 'Bearer ' || decrypted_secret,
    'Accept', 'application/vnd.github+json',
    'X-GitHub-Api-Version', '2022-11-28',
    'User-Agent', 'de-re-coquinaria'
  )
  from vault.decrypted_secrets
  where name = 'github_actions_token';
$$;

-- GitHub's API for the Build workflow.
create function nightly_build_workflow_url() returns text
language sql immutable set search_path = public as $$
  select 'https://api.github.com/repos/f-jooste/de-re-coquinaria/actions/workflows/build.yml';
$$;

-- Returns the pg_net request id, or null if nothing was sent.
create function trigger_nightly_build() returns bigint
language plpgsql set search_path = public as $$
declare
  headers jsonb := nightly_build_headers();
begin
  if headers is null then
    return null;
  end if;
  return net.http_post(
    url := nightly_build_workflow_url() || '/dispatches',
    body := '{"ref": "main"}',
    headers := headers,
    timeout_milliseconds := 10000
  );
end $$;

-- Asks GitHub for this night's Build runs. pg_net sends on commit, so the answer is handled separately.
create function check_nightly_build() returns bigint
language plpgsql set search_path = public as $$
declare
  night   timestamptz := nightly_build_night(now());
  headers jsonb := nightly_build_headers();
  new_id  bigint;
begin
  -- The first minutes belong to the 03:00 trigger; checking then could trigger a second build.
  if headers is null
     or now() < night + interval '4 minutes'
     or exists (select 1 from nightly_build where done_night = night) then
    return null;
  end if;

  new_id := net.http_get(
    url := nightly_build_workflow_url() || '/runs',
    params := jsonb_build_object(
      'branch', 'main',
      'created', '>=' || to_char(night at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'per_page', '100'
    ),
    headers := headers,
    timeout_milliseconds := 10000
  );
  update nightly_build set request_id = new_id, requested_at = now();
  return new_id;
end $$;

-- Acts on the answer to the last check, once it has arrived.
create function handle_nightly_build_answer() returns text
language plpgsql set search_path = public as $$
declare
  pending  nightly_build;
  response net._http_response;
  answer   jsonb;
  outcome  text;
begin
  select * into pending from nightly_build;
  select * into response from net._http_response where id = pending.request_id;
  if not found then
    return null;
  end if;

  -- A check made since the read above keeps its request, to be handled next time.
  update nightly_build set request_id = null, requested_at = null where request_id = pending.request_id;

  -- An answer from before 03:00 says nothing about the new night.
  if nightly_build_night(pending.requested_at) <> nightly_build_night(now()) then
    return null;
  end if;

  if response.status_code = 200 and pg_input_is_valid(response.content, 'jsonb') then
    answer := response.content::jsonb;
  end if;

  outcome := nightly_build_decision(now(), answer);
  if outcome = 'done' then
    update nightly_build set done_night = nightly_build_night(now());
  elsif outcome = 'trigger' then
    perform trigger_nightly_build();
  end if;
  return outcome;
end $$;

-- Only the schedule may run these. Supabase grants execute to anon and authenticated by default.
revoke execute on function
  nightly_build_night(timestamptz),
  nightly_build_decision(timestamptz, jsonb),
  nightly_build_headers(),
  nightly_build_workflow_url(),
  trigger_nightly_build(),
  check_nightly_build(),
  handle_nightly_build_answer()
from public, anon, authenticated;

-- Cron runs in UTC: 01:00 is 03:00 SAST.
select cron.schedule('nightly-build-trigger', '0 1 * * *', 'select public.trigger_nightly_build()');
select cron.schedule('nightly-build-check', '*/5 * * * *', 'select public.check_nightly_build()');
select cron.schedule('nightly-build-answer', '* * * * *', 'select public.handle_nightly_build_answer()');
-- pg_cron never clears its own run history.
select cron.schedule(
  'cron-history-cleanup',
  '30 2 * * *',
  $$delete from cron.job_run_details where start_time < now() - interval '7 days'$$
);
