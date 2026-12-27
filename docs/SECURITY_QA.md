# Bubble Chat security and traffic QA

The `pnpm qa:security` suite is a bounded adversarial API check for the local Supabase stack.

## Safety boundary

- The runner reads the local Supabase API URL and refuses to run unless it is plain HTTP on loopback (`localhost`, `127.0.0.1` or `::1`).
- It creates disposable `@bubble.local` accounts and test rooms, then deletes both in a `finally` cleanup.
- It does not contact the production Supabase project, Vercel deployment, real users, FCM, or external services.
- The load is intentionally bounded: 48 concurrent message inserts, plus a small number of negative authorization and validation probes. This is a regression test, not a DDoS benchmark.

## Attack and failure classes covered

- Room membership IDOR: reading or writing messages in rooms the caller has not joined.\n- Room-code enumeration: 20 join attempts per account per rolling minute; unknown and throttled codes return the same neutral result.
- Cross-room IDOR: using a valid room identifier without membership.
- Identity spoofing: supplying another user's `sender_id` and a forged sender name.
- Privilege escalation: non-moderators creating channels and non-owners changing member roles.
- Input abuse: malformed room codes, blank messages, and messages over the 2,000-character limit.
- SQL-looking payloads: message text containing SQL syntax remains data and cannot alter the schema.
- Traffic bursts: multiple authenticated identities send messages concurrently.
- Rate limiting: the ninth message in a user's 10-second window must be rejected.

The existing pgTAP suite separately checks database grants, RLS policies, notification controls, cosmetics ownership, blocking, room roles, and push-device token isolation. The Playwright mobile journey also checks that hostile HTML in a chat message is rendered as inert text.

## Limits

Passing these checks does not certify the service against real-world DDoS, infrastructure compromise, credential theft, malicious dependencies, or every possible authorization bug. Before launch, also review production Supabase policies and secrets, enable appropriate platform protections, and run a separately authorized external penetration test against a staging deployment.
