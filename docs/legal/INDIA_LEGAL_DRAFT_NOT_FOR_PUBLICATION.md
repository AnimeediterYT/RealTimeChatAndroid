# Bubble Chat — India Privacy & Terms Draft (NOT FOR PUBLICATION)

> **Status:** Working draft only. This is not legal advice and is not ready to publish. The operator must replace every `[REQUIRED ...]` field, verify actual data flows and subprocessors, and obtain review from an Indian technology/privacy lawyer before launch.

**Last reviewed:** 3 December 2026  
**Service:** Bubble Chat (web and Android application)  
**Operator / Data Fiduciary:** Godawar Naveen Kumar (individual operator; not a registered company, based on information provided)  
**Registered / principal address:** [REQUIRED: complete postal address]  
**Privacy contact:** bubblechat.support@gmail.com  
**Grievance contact / officer:** Godawar Naveen Kumar (individual operator); bubblechat.support@gmail.com (same inbox as general support and privacy requests; formal grievance tracking and escalation process must be implemented)  
**Effective date:** [REQUIRED]

---

## 1. Privacy Notice

### 1.1 Scope and operator

This notice describes personal data processed through Bubble Chat, including its website, Android application, account features, rooms, direct messages, profiles, and related support channels. The operator named above is responsible for determining the purposes and means of processing. Do not publish this notice until the operator identity and contact details are completed.

### 1.2 Data categories

Depending on the features used, Bubble Chat may process:

- **Account and authentication data:** email address, authentication identifiers, password-verification data handled by the authentication provider, account status, and sign-in/session metadata.
- **Profile data:** username, display name, biography, avatar, profile banner, profile appearance choices, and user-selected cosmetics.
- **Communications:** room messages, direct messages, message reactions, replies, room codes, channel metadata, and uploaded file metadata/content.
- **Social data:** friend requests, friendships, blocks, room memberships, conversation membership, and user-generated reports or support requests.
- **Technical and security data:** IP/device/browser information processed by hosting, authentication, storage, and security providers; timestamps; diagnostic and abuse-prevention events.
- **Preference data:** notification preferences, read states, saved rooms, and other settings.

**Operator verification required:** confirm the actual fields collected by the deployed build, SDKs, hosting logs, analytics, Android permissions, and support systems. Remove categories that are not collected and add any missing categories.

### 1.3 Purposes

Data is used only for documented service purposes, including account creation and authentication, profile display, delivery of messages and files to intended recipients, room membership and access control, friend and block functionality, notifications, user support, security, fraud/abuse prevention, service reliability, and legal compliance.

Do not use private messages, room content, or uploaded files for advertising, profiling, or model training unless a separate lawful basis, transparent notice, and any required consent are implemented.

### 1.4 Recipients and service providers

The service currently uses or is designed to use third-party infrastructure such as Supabase (authentication, database, realtime and storage), Vercel (hosting and deployment), and Google/Android platform services where applicable. The operator must maintain a current subprocessor list identifying each provider, its role, relevant data categories, processing location, retention, and contractual safeguards.

No provider should be described as a recipient until its actual production configuration and contract have been verified. Do not include secrets, API keys, or private endpoints in this notice.

### 1.5 Cross-border processing

Some service providers may process or store data outside India. The operator must identify actual processing locations and review applicable Indian transfer restrictions, contractual protections, and provider terms before publication. Do not promise that data remains in India unless verified technically and contractually.

### 1.6 Retention

Retain personal data only for as long as necessary for the stated purpose, legal obligations, security, dispute handling, and account operation. The operator must set and publish specific retention periods for:
- account/profile data after account closure;
- messages and attachments;
- security and abuse logs;
- backups;
- support/grievance records; and
- billing or transaction records, if introduced.

**[REQUIRED: insert approved retention schedule and deletion workflow.]**

### 1.7 Security

Bubble Chat uses access controls intended to restrict room content to room members and private conversations to their participants, together with authentication, database policies, and controlled file access. No system can guarantee absolute security. The operator must maintain incident response, access review, backup, vulnerability management, and breach communication procedures.

Do not claim end-to-end encryption: the current application architecture does not establish that messages are end-to-end encrypted.

### 1.8 User requests and rights

Subject to applicable law and verification, users may contact the privacy contact above to request access to information, correction, completion, updating, erasure, withdrawal of consent where consent is the basis, or grievance redressal. The operator must implement identity verification, response timelines, appeal/escalation handling, and a record of requests.

### 1.9 Children and age-appropriate safeguards

Bubble Chat is intended to be available to users of all ages, including children under 18. Under the DPDP framework, a child is a person under 18. The operator must verify the provisions and commencement dates applicable on the actual launch date and obtain Indian legal review.

The intended product-safety policy is:
- Children may participate in public rooms, subject to room rules, reporting, blocking, moderation, and age-appropriate safety controls.
- An adult may not initiate a direct message to a child unless the child has first accepted that adult's friend request. The product must enforce this rule server-side; a client-only restriction is insufficient.
- A user must be able to block and report another user. Blocking must prevent further contact and revoke access as implemented by the service.
- Child accounts and child personal data must not be used for targeted advertising or behavioural tracking where prohibited by applicable law.
- Implement a reliable age-handling process and verifiable parental consent before processing children's personal data where required by the DPDP Act/Rules. Do not treat a self-declared birth date as verifiable parental consent.
- Apply age-appropriate moderation, escalation, safety reporting, and response procedures. Do not promise that automated moderation alone prevents harmful interactions.

**Release gate:** These are approved product-policy requirements, not a statement that every safeguard is already implemented. Do not enable child registrations or publish this notice until age handling, parental-consent workflows where required, adult-to-child DM restrictions, reporting/blocking, moderation operations, and data-protection controls have been implemented and tested.

### 1.10 Contact and grievances

Privacy questions, rights requests, and formal grievances use the same monitored inbox:  
**Email:** bubblechat.support@gmail.com  
**Responsible person:** Godawar Naveen Kumar (individual operator)  
**Postal address:** [REQUIRED]  
**Process:** General support and formal grievances must be logged and tracked separately, acknowledged, escalated where needed, and answered within the timelines required by applicable law. The operator must define and implement the intake, acknowledgement, escalation, and response workflow before publication.

---

## 2. Terms of Service

### 2.1 Acceptance and eligibility

Bubble Chat is intended for users of all ages, including users under 18. By creating an account or using Bubble Chat, you agree to these Terms and the Privacy Notice. You must provide accurate account information and comply with applicable law. For child users, the operator will implement age handling and obtain verifiable parental consent where required by applicable law before processing their personal data. Child access remains subject to the safety controls described in the Privacy Notice and these Terms.

### 2.2 Accounts and security

You are responsible for protecting access to your account and notifying the operator of suspected compromise. Do not share credentials or attempt to bypass authentication, room membership, blocks, or access controls.

### 2.3 User content and communications

You retain rights you hold in content you submit. You grant the operator a limited, non-exclusive, worldwide licence to host, store, reproduce, transmit, and display that content solely as necessary to operate, secure, and support the service. This licence ends when the content is deleted, subject to backups, recipient copies, legal retention, and other lawful exceptions.

You are responsible for ensuring you have rights to content you upload or send. Do not upload unlawful, infringing, abusive, threatening, exploitative, or malicious content.

### 2.4 Rooms, direct messages, blocks

Room access is controlled by membership. Do not attempt to access rooms or conversations without authorization. Unfriending may not remove access to an existing direct conversation; blocking is the control intended to prevent further contact and revoke the blocked account's access as implemented by the service. Users should not assume that deleting a local view deletes copies already received by another participant.

### 2.5 Prohibited conduct

You must not:
- violate law or another person's rights;
- harass, threaten, stalk, exploit, or impersonate another person;
- distribute malware, spam, scams, or unauthorized advertising;
- probe, scrape, overload, or interfere with service infrastructure;
- evade blocks, rate limits, moderation, or security controls;
- upload content that exploits or endangers children; or
- use the service to coordinate criminal activity.

### 2.6 Moderation and enforcement

The operator may investigate reports, remove content, restrict features, suspend accounts, or preserve information where reasonably necessary for safety, security, legal compliance, or enforcement of these Terms. The operator must publish a workable reporting and appeal process before launch.

### 2.7 Availability and changes

The service may change, be interrupted, or be discontinued. The operator will provide notice of material changes where required by law. No uptime or data-loss guarantee is made unless a separate written service commitment says otherwise.

### 2.8 Disclaimers and liability

To the extent permitted by applicable law, the service is provided on an as-available basis. Nothing in these Terms excludes liability that cannot lawfully be excluded, or limits statutory rights.

### 2.9 Suspension and termination

You may stop using the service and request account deletion through [REQUIRED: implemented account deletion route/contact]. The operator may suspend or terminate access for material breaches, safety concerns, security incidents, or legal requirements, subject to applicable law.

### 2.10 Governing law and disputes

These Terms are governed by the laws of India, subject to mandatory consumer and other statutory rights. **[REQUIRED: choose a lawful and appropriate jurisdiction/venue clause with Indian counsel; do not insert an arbitrary city.]**

### 2.11 Contact

Operator: Godawar Naveen Kumar (individual operator)  
Address: [REQUIRED]  
Support: bubblechat.support@gmail.com  
Grievance contact: Godawar Naveen Kumar via bubblechat.support@gmail.com (same inbox as support; formal grievance tracking and response workflow required)

---

## 3. Release checklist — mandatory before publication

- [x] Insert operator's legal name, individual-operator status, and privacy/support email. Full postal address and final grievance process remain outstanding.
- [ ] Confirm whether the operator is a Data Fiduciary and document any processor relationships.
- [ ] Verify every collected field, analytics SDK, hosting log, crash report, Android permission, and storage path against the deployed code.
- [ ] Publish a current subprocessor list and verify provider contracts and processing locations.
- [ ] Approve a data retention schedule and implement account deletion, attachment deletion, backup expiry, and request handling.
- [ ] Implement a standalone, clear privacy notice and consent/withdrawal flows appropriate to the actual processing and commencement timeline.
- [x] Record the intended all-ages policy and adult-to-child DM restriction as product requirements; implementation and legal verification remain release gates.
- [ ] Implement reliable age handling and verifiable parental-consent workflows where required.
- [ ] Enforce the adult-to-child DM restriction server-side (adult may DM a child only after the child accepts the adult's friend request); test bypass attempts.
- [ ] Implement and operationalize age-appropriate moderation, reporting, blocking, escalation, and response procedures.
- [ ] Verify that child personal data is not used for prohibited targeted advertising or behavioural tracking.
- [x] Select one contact email for support, privacy requests, and formal grievances: bubblechat.support@gmail.com. This records the contact choice only; the grievance intake, acknowledgement, escalation, and response workflow still must be implemented.
- [ ] Implement security incident triage, evidence preservation, and legally required notifications.
- [ ] Confirm that private messages are **not** represented as end-to-end encrypted.
- [ ] Have Indian counsel review the final notice and terms, including consumer, intermediary, IT Rules, DPDP Act/Rules, and any sector-specific requirements.
- [ ] Record approval owner and publication date.

## 4. Legal timing note

The Digital Personal Data Protection Act, 2023 and Digital Personal Data Protection Rules, 2025 have phased commencement. The Gazette notifications set some provisions to commence on publication, some one year later, and most substantive provisions eighteen months after publication. The operator must verify the precise provisions in force on the actual launch date and prepare for the later commencement dates; this draft is not a substitute for that analysis.

Primary references:
- [Digital Personal Data Protection Rules, 2025 — Gazette of India, G.S.R. 846(E)](https://egazette.gov.in/WriteReadData/2025/267650.pdf)
- [Commencement notification — Gazette of India, G.S.R. 843(E)](https://egazette.gov.in/WriteReadData/2025/267647.pdf)
- [MeitY / Press Information Bureau explanation of the notified Rules](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190655)

---

**Publication gate:** This file is a structured drafting aid. It must not be presented to users as final legal terms until all required operator-specific information, implementation facts, and legal review are complete.
