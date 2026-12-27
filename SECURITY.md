# Security

## Reporting a problem

This repository is a **showcase** of a private product. If you find a vulnerability, please **do not open a public
issue**: use GitHub's _Report a vulnerability_ (Security tab → _Advisories_) or contact the author through the
profile linked from this repository. You will get an answer as soon as possible.

The local demo (`npm run demo`) uses **public sample passwords and fake accounts** and refuses to run anywhere but
`localhost`. Never expose it to a network.

## Security model in short

| Area               | What is done                                                                                                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Passwords          | argon2id; minimum 12 characters; attempt limiting per account and per IP                                                                                                                                           |
| Sessions           | HttpOnly, SameSite cookies (`Secure` and `__Host-` prefixed in production); permissions re-read on every request                                                                                                   |
| Second factor      | Authenticator app (TOTP) with recovery codes; email code for ordinary users only; sensitive actions require the strong factor and recent re-authentication                                                         |
| CSRF               | Signed double-submit token plus origin check on every state-changing request                                                                                                                                       |
| Secrets at rest    | AES-256-GCM envelope encryption; master key outside the database; gateway tokens stored as hashes only                                                                                                             |
| Registration       | Closed: invitation only, with email verification and an age declaration                                                                                                                                            |
| Authorization      | Owner / delegated admin / user; delegated permissions by area and level, optionally expiring; never-delegated actions stay owner-only                                                                              |
| Outbound requests  | Hardened client for user-supplied MCP servers: https only, certificate always verified, DNS resolved once and pinned to a verified public address (anti-rebinding), redirects never followed, time and size limits |
| HTTP hardening     | Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, 256 KiB JSON body cap, RFC 9457 error format                                                                                  |
| Auditing           | Append-only audit trail; no secrets, no content, no raw IPs where avoidable                                                                                                                                        |
| Isolation          | A test walks the entire route table to prove one person cannot reach another's data                                                                                                                                |
| Supply chain       | `npm ci --ignore-scripts`, lockfile, GitHub Actions pinned by commit hash with minimal token permissions                                                                                                           |
| Repository hygiene | No credentials in the history (scanned with gitleaks; test fixtures are fake values)                                                                                                                               |

## Deliberately left out

The method used to detect attempts to evade a moderation penalty is **not published**: knowing it would help to get
around it. The code keeps the interface and says so where the method was.

## Out of scope for this repository

Production infrastructure (network isolation, tunnels, access proxy, backups) is operated privately and is not part of
this code sample.
