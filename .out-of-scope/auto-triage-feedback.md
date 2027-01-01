# Auto-triage of Feedback

Feedback is not triaged automatically. It arrives labelled `needs-triage`, and the maintainer triages it by hand with the `/triage` skill.

## Why this is out of scope

- Triage is where the maintainer decides what gets built. An unattended agent would take that decision away.
- Running an agent on each new issue needs an API credential in the repository and costs money per run.
- Only invited Admins can send Feedback, so the volume is small enough to handle by hand.

## Prior requests

- #37: "Auto-triage feedback"
