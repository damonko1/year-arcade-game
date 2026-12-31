# Beta release and incident checklist

Use with the [operations guide](../../LAUNCH.md). Keep incident notes and all backups private.

## Before a deployment

- [ ] Record the live revision from the X-Recall-Release header, the previous successful Render deploy, storage schema version and UTC time of the last verified backup. Confirm that the previous code can read the candidate schema.
- [ ] Check the candidate with Node 24, `npm ci`, `npx playwright install chromium firefox webkit` and `npm run preflight`. Verify GitHub checks on the exact combined commit. Run `npm run soak` after significant changes to game state or request volume. It runs locally for about six minutes.
- [ ] Verify an existing Daily can still resume on the candidate. Use an isolated fixture with an in-progress game from the live release. Check both players' results in a completed private match. Confirm the intended Google access and tracking settings.
- [ ] Avoid deployments during active matches. Hosting uses a single instance. Practice runs and live rooms are temporary. A release can interrupt them.
- [ ] After owner approval, deploy the chosen revision with the existing disk and environment. Confirm `npm run check:live -- COMMIT` with its full SHA. Check the next scheduled run and a verified backup receipt.

## When an alert arrives

1. Record the UTC time, live revision, symptom and affected modes. Pause invitations for a service outage, wrong account, lost or duplicated progress, unexpectedly visible data or an unverified backup. Use maintenance mode to stop gameplay writes if continuing would risk more data. Confirm existing private access before changing settings.
2. Check the lobby, /app.js, /healthz and /monitorz. Check from a second network when possible. If only the monitor failed, check its execution history and email delivery. Avoid restarting a working game just to clear a backup alert.
3. If /healthz fails, check the Render process and persistent mount, SQLite locks and free space. Keep the disk attached. If only /monitorz fails, check storage, backup verification time and bucket size. Compare with the thresholds in the [recovery table](../../LAUNCH.md#production-health-and-recovery).
4. Preserve the incident state and logs privately. Avoid storing raw requests, guesses, cookies, email, room links, paths or secrets in issues. Stop and investigate before replacing data. A rollback of code cannot repair corrupted records.

## Choose a recovery path

**Code regression.** If the prior version can read the current schema, roll back to that known-good revision with the same disk. Confirm the release header and environment again. If it cannot read the schema, keep writes paused and prepare a compatible fix.

**Data recovery.** With writes stopped, preserve the current disk separately. Restore a known verified snapshot into a new private directory on a trusted recovery host. Use `npm run restore -- YYYY-MM-DD NEW_DIRECTORY` with credentials in the environment. The directory must be new. Test the copy in isolation. Check integrity, schema compatibility, profile counts, Daily results and the possible loss window since the snapshot. Reconcile deletions since the backup, invalidate restored sessions and review guest access before an owner-approved cutover. Never restore directly over the live database.

**Monitor or mail issue.** Inspect trigger execution history and the inbox including spam. Confirm exactly one five-minute check. A scheduler can complete while a site is unhealthy, so inspect its logged result. Use an isolated drill to verify email delivery. Avoid taking production offline for a test.

## Reopen

- [ ] Check the live revision, both health endpoints, real lobby assets, a disposable guest and private duel, and the latest verified backup. Confirm monitoring resumes. Expect a recovery message only after a sustained incident produced an alert.
- [ ] Record the end time, affected players, any lost progress and open follow-up. Prepare a short explanation for testers and request owner approval before sending. Add a local regression test.
