# Bubble Chat — India privacy, safety and legal-readiness implementation plan

**Status:** Engineering plan only — not a legal opinion or a publishable policy.
**Prepared:** 1 December 2026
**Age policy:** Undecided. Do not assume 18+ only, and do not enable child accounts without a compliant guardian-consent path.

## 1. Decisions that must be supplied by the operator

Do not publish final legal notices or claim compliance until these are confirmed:
- Legal operator name and form (individual, proprietorship, partnership, LLP, company, etc.).
- Registered/principal business address and country of establishment.
- Public privacy contact and grievance officer's name, role, email and postal contact.
- Whether Bubble Chat is operated as a hobby/personal project or a commercial service, and whether paid digital goods, ads, analytics or other monetisation will be introduced.
- Intended countries/regions served and whether the service is intended for children.
- Final age policy: (a) adults only, or (b) users under 18 with a verifiable parent/guardian-consent process and child-safe product controls.

Use real monitored contacts. Do not ship invented names, email addresses, addresses, or response promises.

## 2. Legal framework to validate with Indian counsel

### Digital Personal Data Protection Act, 2023 and DPDP Rules, 2025

The commencement notification dated 13 November 2025 phases the Act in. Sections 2, 18–26, 35, 38–43 and parts of section 44 commenced on publication; section 6(9) and section 27(1)(d) are scheduled one year later; most operational duties in sections 3–17 and related provisions are scheduled eighteen months after publication (13 May 2027, subject to the Gazette wording and any later notification). Build the controls before the operational provisions commence and re-check the Gazette before launch.

Design for:
- Clear, standalone notice describing personal data, purposes, user choices and how to exercise rights.
- Consent that is free, specific, informed, unconditional and unambiguous, with affirmative action; separate optional purposes from account-essential processing.
- Easy consent withdrawal, as easy as giving consent.
- Data-principal request workflows for access, correction, completion, updating, erasure and grievance.
- Reasonable security safeguards, processor contracts, retention limits, deletion and breach-response procedures.
- A documented data inventory and purpose/retention schedule.
- Child-data safeguards if the final product serves users under 18. The Act defines a child as under 18; verifiable parental consent and restrictions on harmful processing, tracking/behavioural monitoring and targeted advertising must be assessed before processing child data, subject to statutory exemptions.

Do not treat a date-of-birth field or an unchecked “I am 18+” box as verifiable parental consent.

### Information Technology Act, 2000 and IT Intermediary Rules, 2021 (as amended)

Bubble Chat's user-generated rooms, messages and profiles may make it an intermediary. Counsel should confirm the applicable category and due-diligence obligations. The 10 February 2026 amendment came into force on 20 February 2026. The consolidated rules now include a 24-hour acknowledgement and 7-day resolution period for general grievances, a 36-hour period for certain Rule 3(1)(b) removal grievances, and a 2-hour response/removal period for specified intimate imagery/sexual content/impersonation complaints. The exact complaint category and trigger must be triaged by trained staff; these are not interchangeable generic SLAs.

Plan for:
- Published terms, privacy policy, prohibited-content rules and grievance mechanism.
- Named Grievance Officer and monitored contact details where required.
- Complaint acknowledgement, tracking, evidence preservation, reasoned decisions and escalation.
- Urgent handling of specified intimate-image, sexual-content and impersonation complaints.
- Lawful government/court requests and preservation handling.
- Periodic user notices/awareness required by the current rules, where applicable.
- Assessment of whether any Significant Social Media Intermediary thresholds or additional duties apply; do not assume they do.

### Other regimes to review

- Consumer Protection Act, 2019 and Consumer Protection (E-Commerce) Rules, 2020 if the service offers paid cosmetics, subscriptions, digital goods or other commercial transactions.
- Copyright Act, 1957 and takedown/counter-notice handling for user-uploaded content.
- Information Technology Act and applicable criminal laws for unlawful content and lawful requests.
- CERT-In Directions (28 April 2022) for incident reporting, logs and retention, to the extent applicable.
- Payment, tax and foreign-user obligations before enabling monetisation or international expansion.

## 3. Product implementation — ordered work

### A. Policy and consent foundation
- Publish versioned Terms of Service, Privacy Notice, Community Guidelines, Cookie/Analytics Notice (if applicable), and grievance contact page.
- Show Terms, Privacy and Community Guidelines links beside account creation.
- Require affirmative acceptance of the current Terms and Privacy Notice at registration; record policy version IDs, server timestamp, account ID, locale and acceptance source.
- Keep optional analytics/marketing consent separate and off by default.
- Re-prompt only when a material policy version changes; preserve old versions and acceptance history.
- Do not write final policy text until operator identity, contact and product data inventory are confirmed.

### B. Age policy — configurable, not guessed
- Keep the setting explicitly undecided until the operator chooses.
- Do not collect full date of birth by default; collect the minimum age signal required by the selected and legally reviewed approach.
- If adults-only is selected: provide a clear age declaration and proportionate age-assurance assessment; define treatment of suspected underage accounts and appeals.
- If minors are permitted: implement a verifiable parent/guardian consent flow before processing child personal data, guardian relationship/authority checks, consent withdrawal, age-appropriate notices, child-safety defaults, and restrictions on profiling/tracking/targeted advertising. A checkbox alone is insufficient.
- Do not turn on either mode in production until counsel signs off on the selected flow and any applicable exemptions.

### C. Privacy rights and account lifecycle
- Add authenticated privacy request intake for access/correction/update/erasure/withdrawal/grievance.
- Give each request a reference ID, received timestamp, category, status, assigned reviewer and response history.
- Verify requester identity without collecting excessive documents.
- Add account deletion that revokes sessions, disables access, deletes or de-identifies personal data on a documented schedule, and explains narrowly retained records required by law/security.
- Define backup expiry, message/attachment retention, moderation evidence retention and processor deletion obligations.
- Do not promise instant erasure where lawful retention or safety-preservation duties apply.

### D. Trust, safety and intermediary operations
- Add report flows for message, room, profile, impersonation, harassment, spam and unlawful content.
- Capture target identifiers, category, reporter contact (where needed), timestamps and relevant evidence securely.
- Add block/mute controls, moderator queue, action audit log, appeals and repeat-abuse escalation.
- Build urgent triage for specified intimate imagery/sexual content/impersonation reports, with restricted access and a documented escalation path.
- Publish prohibited-content rules and explain reporting outcomes.
- Add a staffed grievance inbox/queue before publishing any named officer or SLA.

### E. Security and governance
- Maintain data inventory, data-flow map, purpose/retention schedule and processor register.
- Minimise profile fields and public directory exposure; keep private messages and room content access-controlled.
- Enforce RLS and server-side authorization on all request/report tables; never trust client-supplied user IDs or policy timestamps.
- Add rate limits, abuse detection, audit logging, encrypted transport/storage, secret rotation and least-privilege staff access.
- Create incident response runbook covering containment, assessment, evidence, regulator/user notices and post-incident review.
- Review backups, exports, logs, analytics and support tooling for personal-data leakage.

## 4. Suggested data model

Implement only after schema review and tests:
- legal_policy_versions: immutable policy key, version, locale, effective date, content checksum.
- legal_acceptances: account ID, policy key/version, server-side accepted timestamp, locale and source; append-only, user-readable, not user-editable.
- privacy_requests: request ID, account ID, request category, description, status, timestamps and reviewer audit.
- content_reports: reporter, target type/ID, category, urgency, evidence references, status and action audit.
- grievance_cases: case ID, linked report/request, acknowledgement and resolution timestamps, owner and decision.
- age_assurance_state: only the minimum state needed for the chosen policy; no raw identity documents in ordinary application tables.
- Separate restricted moderation evidence from normal chat access; apply explicit retention and access policies.

All exposed tables require RLS. Use server-generated timestamps, immutable policy versions, append-only acceptance evidence, strict per-user access, and restricted staff/service-role access. Never put service-role credentials in the browser.

## 5. Release gates

Do not call Bubble Chat legally compliant or publicly launch the compliance layer until all are true:
1. Operator identity and monitored legal/grievance contacts are confirmed.
2. Indian counsel reviews the final policy text and applicability analysis.
3. Age policy and any guardian verification design are selected and tested.
4. Consent capture is enforced server-side and policy history is auditable.
5. Privacy requests, account deletion, reporting and grievance queues have an actual owner and tested operating process.
6. Security/RLS tests prove one user cannot read or alter another user's requests, reports or consent history.
7. Retention, backups, incident response, vendor contracts and breach workflows are documented.
8. Production configuration, email confirmation and redirect URLs are separately tested; local-development shortcuts cannot affect production.

## 6. References checked on 1 December 2026

- Digital Personal Data Protection Act, 2023 — India Code: https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf
- DPDP Act commencement notification, G.S.R. 843(E), 13 November 2025 — MeitY Gazette copy: https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf
- Digital Personal Data Protection Rules, 2025 — MeitY: https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa
- IT Intermediary Rules amendment, G.S.R. 120(E), 10 February 2026 — Gazette: https://egazette.gov.in/WriteReadData/2026/269993.pdf
- Consolidated IT Rules updated May 2026 — Ministry of Information & Broadcasting: https://www.mib.gov.in/sites/default/files/2026-05/it-rules-2021-2.pdf

**Legal caveat:** This is an engineering readiness plan, not legal advice. Applicability depends on the operator, user base, service classification, scale and actual data practices. Obtain advice from an Indian lawyer before launch.