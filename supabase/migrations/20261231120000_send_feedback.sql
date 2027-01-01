-- Files an Admin's Feedback as a GitHub issue.

-- Synchronous, unlike pg_net, so that the Admin can be told whether it was sent.
create extension if not exists http with schema extensions;

-- feedback is {type, areas, title, wanted, context}; the type is also the issue's label.
-- Raises an exception unless GitHub created the issue. Security definer, as only the owner can read Vault.
create function send_feedback(feedback jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  token    text;
  response extensions.http_response;
begin
  -- A missing field makes its check null, which must count as a failure.
  if (
    feedback->>'type' in ('bug', 'feature request')
    -- A case, as the list must not be read before it is known to be one.
    and case when jsonb_typeof(feedback->'areas') = 'array' then (
      select count(*) > 0 and count(*) = count(distinct area) from jsonb_array_elements(feedback->'areas') as area
    ) end
    and feedback->'areas' <@ '["Recipes", "Hero Photos", "Search & browsing", "Categories & Tags", "Log in", "Look and feel", "Other"]'
    and jsonb_typeof(feedback->'title') = 'string'
    and jsonb_typeof(feedback->'wanted') = 'string'
    and jsonb_typeof(feedback->'context') = 'string'
    and feedback->>'title' ~ '\S' and char_length(feedback->>'title') <= 256
    and feedback->>'wanted' ~ '\S' and char_length(feedback->>'wanted') <= 10000
    and feedback->>'context' ~ '\S' and char_length(feedback->>'context') <= 10000
  ) is not true then
    raise exception 'Feedback is incomplete or invalid' using errcode = 'check_violation';
  end if;

  select decrypted_secret into token from vault.decrypted_secrets where name = 'github_issues_token';
  if token is null then
    raise exception 'no GitHub token in Vault, so Feedback cannot be sent';
  end if;

  -- The default of 1 second to connect is tight. The whole request still ends after 5 seconds, by default,
  -- which is within the 8 seconds Supabase allows a logged-in caller's statement.
  perform extensions.http_set_curlopt('CURLOPT_CONNECTTIMEOUT', '3');

  -- No connection, or no answer in time, raises an exception by itself.
  response := extensions.http((
    'POST',
    'https://api.github.com/repos/f-jooste/de-re-coquinaria/issues',
    array[
      extensions.http_header('Authorization', 'Bearer ' || token),
      extensions.http_header('Accept', 'application/vnd.github+json'),
      extensions.http_header('X-GitHub-Api-Version', '2022-11-28'),
      extensions.http_header('User-Agent', 'de-re-coquinaria')
    ],
    'application/json',
    jsonb_build_object(
      'title', feedback->>'title',
      'body', format(
        E'**Areas:** %s\n\n### What is wanted\n\n%s\n\n### When it would be used, or what happened\n\n%s',
        (select string_agg(area, ', ') from jsonb_array_elements_text(feedback->'areas') as area),
        feedback->>'wanted',
        feedback->>'context'
      ),
      'labels', jsonb_build_array(feedback->>'type', 'needs-triage', 'feedback')
    )::text
  )::extensions.http_request);

  if response.status is distinct from 201 then
    raise exception 'GitHub refused the Feedback with status %', response.status;
  end if;
end $$;

-- Supabase grants execute to all three roles by default, beyond the grant to public.
revoke execute on function send_feedback(jsonb) from public, anon, service_role;
grant execute on function send_feedback(jsonb) to authenticated;
