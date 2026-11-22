# Security policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 1.0.x   | Yes       |

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

Report it privately through GitHub:
[**Report a vulnerability**](https://github.com/zykosince94/query-pulse-frontend/security/advisories/new)
(the repository's **Security** tab → **Report a vulnerability**).

Include what you found, the steps that show it, the version and browser, and what an attacker
gains. You will get an acknowledgement within a few days.

Problems in the API, the collector, stored credentials or the AI assistant belong to the
[backend repository](https://github.com/zykosince94/query-pulse-backend/security/advisories/new);
report them there.

## What counts

For the UI, for example: cross-site scripting or HTML built from data, a redirect after sign-in
that leaves the site, a secret exposed in the bundle or in client storage, or a protected screen
that renders without a session.

Out of scope: the local demo credentials in the documentation, and issues that need an
already-compromised browser or host.
