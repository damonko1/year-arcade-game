# RecallBuzzer release guide

[Game](https://playrecallbuzzer.com) · [Progress and owner review](LAUNCH_PROGRESS.md) · [CI](https://github.com/damonko1/year-arcade-game/actions)

## Hosted configuration

Cloudflare publishes DNS-only CNAMEs for `@` and `www` to `recallbuzzer.onrender.com`. Render terminates HTTPS and redirects `www` to the root domain. Keep [the original service URL](https://recallbuzzer.onrender.com) available for returning guests. Each hostname has its own guest cookie. New invitations and score shares use the public domain.

The Render Blueprint keeps one 0.5 CPU / 512 MB Node 24 service and a 1 GB [persistent disk](https://render.com/docs/disks) mounted at /var/data. Only the deployed server can access the mounted file. DB is /var/data/recall.sqlite and PLAYTEST is false. Keep the disk attached during rollback. A deployment interrupts active rooms, Practice runs and friend matches. The guest cookie is required for access to saved stats. Google sign-in requires a configured web client. Analytics, browser diagnostics and the local backup timer are disabled by default. The private R2 backup schedule is separate.

After a change check the disk mount and live commit, /healthz, /data and the lobby. Use an isolated guest to finish the Daily, leave to the lobby and record the score. Restart during a quiet window. Check the same guest's Daily history, stats and streak. Keep that guest separate from real player profiles. Verify off-site backup transfer and restoration separately.

## Temporary playtest configuration

In temporary playtest mode use PLAYTEST=true and DB=:memory:. The [free service](https://render.com/docs/free) can sleep after 15 idle minutes. Progress, streaks, rooms and matches disappear when the process stops. Do not promise permanent scores. Google, analytics and client reports are disabled. A guest cookie can outlast the server data.

Use `node --env-file=.env server.js` locally with a private copy of [example.env](example.env). Keep development isolated. For a file-backed rehearsal, use a fresh temporary directory, an absolute DB path, PLAYTEST=false and no Google client. Do not copy live player data to developer machines for testing.

## Release checklist

1. Start from a clean checkout of the intended commit. Check `git status -sb` and `git rev-parse HEAD`. Review bank IDs, schema changes, host settings and the last successful release.
2. Run `npm ci`, `npm test`, `npm run bank`, `npm run benchmark`, then `npx playwright install chromium firefox webkit` and `npm run test:browser`. CI runs functional, content and browser tests on main and pull requests. Benchmark traffic is loopback only.
3. For durable storage, make and verify a private backup before any schema update. Check a restored copy on the target release. Record the old commit and configuration. Avoid deployments during play. Use a UTC day boundary for schedule changes.
4. Check that the GitHub run passed. Use Manual Deploy for the selected release on the existing service. Confirm Render reports Live, the expected source and no failed tests. Check /healthz and X-Recall-Release. The release header is the first 12 characters of RENDER_GIT_COMMIT when available.
5. For the temporary guest service only, run `npm run verify -- https://temporary-host.example FULL_COMMIT_SHA`. This creates test guest profiles, compares two Dailies with the calendar, checks Practice and plays a full duel. It stops before playing if saved mode or tracking is enabled. For a durable release, use a designated test environment and check live static resources without generating player activity.
6. From a real phone, open an invitation, type a year, test an interruption and send a scorecard with the native share sheet. Check the preview in messaging apps. Record results and regressions.

## Incident response and rollback

- If a release fails before serving traffic, verify the previous release and its health. Avoid repeating deploys until the cause is known.
- For a broken release with ephemeral data, use Manual Deploy → Deploy a specific commit and select the last known good commit. Progress will reset. Verify the release header, Daily schedule and room behavior again.
- For durable data, stop new play and take a fresh incident copy. Use MAINTENANCE=true to show a temporary interruption page and return 503 on the API. Health and help routes remain available. A settings change can restart the instance. For startup failures use the host's traffic controls.
- When schema versions differ, do not start an older writer on the upgraded database. The first migration adds an explicit activity column. Earlier two-column writers need their pre-upgrade snapshot. Restore to a new path, validate on an isolated instance and reconcile recent completions, deletion requests and expired sessions before switching. Keep the original until recovery is verified. Get approval for any actual data loss.
- Disable maintenance after a successful check. Notify affected players through the agreed channel. Log incident time, affected modes, release, impact and corrective action without credentials or player data.

## Durable storage and backups

Use one paid instance with a [persistent disk](https://render.com/docs/disks) mounted outside the source tree. Set DB to an absolute file path on the mount, NODE_ENV=production and PLAYTEST=false. Startup rejects a relative or memory-only production DB. This guard cannot verify the mount is durable. Verify writes across restart and redeploy. Private rooms, duels and Practice remain in memory.

- Set BACKUP_DIR to a private absolute directory outside public/. Run `DB=/path/to/recall.sqlite BACKUP_DIR=/path/to/copies npm run backup`. The script uses the SQLite backup API and verifies the copy with an integrity check.
- BACKUP_INTERVAL_HOURS accepts 1–168. The timer runs on startup and during process uptime. Leave at 0 until a destination, storage limit, off-host transfer, encryption, expiry and alerts are configured. Local copies accumulate. This timer is independent of the R2 job and should stay disabled in production.
- Test recovery with a copy of the snapshot in a separate directory. Use the matching commit and profile settings. Check /healthz, a test guest, Daily results and streak after restarting. Never publish backups or reuse live session tokens for QA. Set recovery time and maximum data loss targets before launch.
- Sessions expire after 30 days. Hourly cleanup removes expired sessions. GUEST_RETENTION_DAYS=0 leaves guest expiry disabled. A positive value enables irreversible removal of inactive unlinked profiles. Review and back up before changing this setting. Older rows get an activity timestamp at migration.
- For restricted testing leave GOOGLE_CLIENT_ID unset. Set GOOGLE_TEST_CLIENT_ID and a private comma-separated GOOGLE_TEST_EMAILS list on Render. Open /?signin=test to show the sign-in controls. The server checks the verified identity against that list, even for direct login requests. Google exempts basic sign-in from [test audience restrictions](https://support.google.com/cloud/answer/15549945?hl=en).
- For public sign-in remove both test settings. Set GOOGLE_CLIENT_ID only after registering both the public and original Render [Google web origins](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid). Test real imports, returning logins and sign-out on two devices with a disposable profile. No Google client secret belongs here.

### Remote recovery

Run the production service with `npm start`. Set R2_BUCKET, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and a separate high-entropy BACKUP_ENCRYPTION_KEY in the hosting environment. Keep a copy of the encryption key in a private password manager separate from Render. Losing that key makes existing backups unreadable. The R2 credential should only access this private bucket. Configure Cloudflare to expire objects under `daily/` after seven days.

On startup and at 00:05 UTC the job makes one verified SQLite snapshot per UTC date, compresses and encrypts it, then downloads, decrypts and checks it in a temporary directory. The previous object wins if the service restarts. Failures retry hourly. Watch for `r2_restore_verified` and `r2_backup_failed`. The job refuses new writes above 8 GB total in this bucket. Other account usage, operations and Render transfer charges are separate. Monitor aggregate usage and lifecycle expiration.

For a recovery rehearsal run `npm run restore -- YYYY-MM-DD /path/to/new-private-directory` on a trusted recovery host with those settings. The destination must not exist. Inspect the verified recall.sqlite separately with the matching release. Never restore over a running database. Before a real cutover, stop writes, preserve the current disk, invalidate restored sessions and reconcile player deletions and changes since the snapshot. Test in isolation before reopening.

## Diagnostics and audience measurement

The service logs fixed event names, response status, durations and release IDs. Never include request bodies, invite links, IPs, guesses, sign-in data or stack traces in alerts. Watch for request_failed, round_save_failed, cleanup_failed, slow_or_limited and backup_failed. Confirm alerts reach an owner. A healthy database probe alone does not verify gameplay or persistent storage.

CLIENT_ERRORS=true enables minimal browser error categories after initial API contact. ANALYTICS=true enables aggregate counters plus the last day a player started a game. Both default off. Review disclosures, retention and access before enabling. Run `DB=/path/to/restored-copy.sqlite npm run dashboard` on an authorized local copy to write output/private/dashboard.html. This is a private snapshot, never a public route. Counts represent browser profiles and game starts. Drop-off includes unfinished games and can change. Share clicks do not prove delivery.

## Launch configuration

- PUBLIC_ORIGIN controls canonical, social and sitemap links. Default is https://playrecallbuzzer.com. Moving domains changes cookie and local storage access.
- DAILY_LAUNCH_DATE is optional. Use the intended YYYY-MM-DD in UTC for Daily #001. It only sets numbering. Keep it stable.
- Keep the published calendar pinned. See [bank progress](QUESTION_BANK_PROGRESS.md) for corrections and preparing the next cycle.
- Use the support group as the reply identity. Review privacy disclosures before enabling new data collection.

## Production health and recovery

[Production health](https://github.com/damonko1/year-arcade-game/actions/workflows/monitor.yml) runs every quarter hour on a best-effort schedule. It requests the public lobby, script and two status paths over HTTPS. After two 20-second retry delays, a continuing error fails the workflow. The read-only job sends no player requests, emails or webhooks. A failed run is the alert. Confirm delivery in [GitHub notification settings](https://github.com/settings/notifications). Check the workflow remains enabled after long periods without repository activity. [GitHub schedule limitations](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) include delays and disabling public schedules after 60 days of inactivity.

Run `npm run check:live -- COMMIT` after deploying, replacing COMMIT with a full SHA. This also checks canonical links, HTTPS redirects, sitemap, robots, metadata, the manifest, assets, support contact and release consistency. A manual check verifies reachability. Search indexing and social app caches need separate confirmation.

| Signal | Response |
| --- | --- |
| Lobby fails with healthy probes | Check maintenance mode, script responses and release headers. During a single-instance deployment allow the startup window, then retry. If still broken, roll back the code to the last compatible release. |
| /healthz fails | Check the Render process, SQLite mount, lock errors and available disk. Do not launch a replacement with empty storage. |
| /monitorz fails | Inspect private service logs. The endpoint intentionally returns only availability. Render continues to use /healthz to prevent backup failures restarting a game. |
| disk_pressure or sqlite_check_failed | The hourly check requires 15% free space and 64 MiB available. Preserve a private incident copy, verify the mount and investigate growth. Do not delete players to make room. |
| r2_backup_failed or missing daily verification | Confirm R2 configuration, permissions, recent objects and the last verified date. A failed run alerts immediately on the next probe and retries hourly. A missing receipt gets 20 minutes after startup or until 00:25 UTC for daily rollover. Verify a successful isolated restore before closing the incident. |
| backup_storage_pressure | Inventory reached 7 GB in the private bucket. Check the seven-day lifecycle and overall usage. The service refuses a new upload above 8 GB. Neither threshold limits account billing. |

Record the last verified snapshot date, not just the most recent successful deployment. During a recovery, the interval since that snapshot is the potential loss window. A healthy daily schedule can still lose nearly one day of play. Rehearse the restart and restore tests locally with `node --test launch.test.js r2.test.js monitor.test.js`. The tests use disposable data and do not contact R2.
