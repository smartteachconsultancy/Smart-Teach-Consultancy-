# Security Specification — Smart Teach Consultancy

## 1. Data Invariants
1. **Strict Role Isolation**: Only verified administrators (`smartteachconsultancy@gmail.com` with `email_verified == true` or active entries in `/administrators/{uid}`) may approve documents, verify payments, edit stages, create/suspend accounts, view private `adminNotes`/`reminders`/`driveFiles`, or list all applicants.
2. **Applicant Data Isolation**: An applicant may ONLY read (`get` and `list`) records in `applicants`, `applicantStageProgress`, `documents`, `payments`, `agreements`, `notifications`, and `activityLogs` where `applicantEmail == request.auth.token.email` (with `email_verified == true`) or `authUid == request.auth.uid`.
3. **No Self-Approval / No Payment Self-Verification**: Applicants cannot approve their own documents, cannot mark payments as `Verified`/`Paid`, cannot unlock their own next stage, and cannot mutate `administrators` or `recruitmentStages`.
4. **Input & Size Enforcement**: Every path ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string enforces explicit `.size()` bounds, and every create/update payload enforces strict key allowlists (`hasOnly`).

## 2. "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/applicants/STC-0001`.
2. Applicant A reading Applicant B's document `/documents/doc-b`.
3. Applicant listing `/applicants` without filtering to their own email/UID.
4. Applicant updating `/payments/pay-1` to `status: "Verified"`.
5. Applicant updating `/documents/doc-1` to `status: "APPROVED"`.
6. Applicant updating `/applicantStageProgress/prog-1` to `status: "Completed"`.
7. Applicant reading private `/adminNotes/note-1` or `/reminders/rem-1`.
8. Applicant injecting a shadow field `isAdmin: true` into `/applicants/STC-0001`.
9. Unverified email user (`email_verified == false`) attempting to read admin resources with spoofed `smartteachconsultancy@gmail.com`.
10. Applicant writing to `/recruitmentStages/stage-1` or `/opportunities/opp-1`.
11. Resource exhaustion: passing a 500-character document ID `/documents/<500chars>`.
12. Applicant tampering with `/agreements/agr-1` fee items or changing status back from `Signed` to `Draft Agreement`.
