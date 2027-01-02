# Sending Feedback waits for GitHub

An Admin must be told whether their Feedback was sent, so `send_feedback` calls GitHub with the
synchronous `http` extension and waits for the answer. The nightly build uses `pg_net`, which is
asynchronous and cannot report back.

## Consequences

- Supabase ends a logged-in caller's statement after 8 seconds, so the request must end sooner.
- The connect timeout is 3 seconds, as the default of 1 second is tight.
- The whole request ends after 5 seconds, the extension's default.
