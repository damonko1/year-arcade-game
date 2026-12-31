# RecallBuzzer private beta

Work on `codex/beta-readiness` starts at `1df1211`. No merge, deployment, dashboard, data collection, design or question edits. Use only isolated profiles for test runs. Follow-up items below are separate from the other branches.

## Verification log

- [x] Confirm the original 41 server tests pass under Node 24. Older Node 22.13 failed 12 checks here. Use `nvm install`, `nvm use`, then `npm ci`.
- [x] Enable branch CI for this work and add a runtime check to npm test. Keep the existing main and pull request checks.
- [ ] Measure repeated gameplay with `npm run soak` on temporary SQLite storage.
- [ ] Check score boundaries, reconnects, rate limits, reloads, stale sessions and save recovery.
- [ ] Check slow connections, mobile and desktop browser flows, accessibility, feedback and share cards.
- [ ] Check backup errors, release metadata, monitoring and rollback procedure.
- [ ] Prepare invitations, feedback survey and data handling drafts.

## Owner follow-up

- Test a real Google import only on the browser containing the guest scores to keep. Leave public access off during testing.
- Confirm a message from a nonmember reaches the support group and a reply from Groups shows the group address.
- Test native sharing, app switching and a private match on physical iOS and Android devices.
- Confirm private key custody and account recovery. Keep recovery material out of Git.
- Review beta policy choices and independently approve the release after integrating the other branches.
