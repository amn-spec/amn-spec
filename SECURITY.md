# Security

## Reporting a problem

Please report security problems privately, not in a public issue: open the repository's **Security** tab and choose **Report a vulnerability**. Say what you did, what happened, and which file or page it affects. Leave out real secrets and personal data.

## What is covered

- The JavaScript and Python packages, including `<amn-viewer>` and the pages that `amn page` builds.
- The skills in `skills/`, and the Claude Code plugin in `plugins/`.
- The website at https://amn-spec.org.

Fixes go into `main` and the website. AMN is a draft, so older copies are not patched: if you copied `amn.js`, a skill folder or a generated page, take the new version and rebuild the page.

## What to expect from the tools

- **Diagrams are untrusted input.** Opening an AMN file, a JSON model or a playground link must never run code from it. If it does, that is a security bug.
- **The secret check is a safety net.** `amn page` refuses models that contain common key formats. It can't recognise every secret, so redact before you build.
