# F7R Broadcast Studio V0.6 — Race Control integration

This draft adds a public Broadcast Studio preview and approved-admin controls.
The local Windows engine connects out to the existing Race Control Supabase
project. The local loopback address and OBS browser source do not change.
Only one engine can hold the program slot at a time.

## Activate after review (outside a race)
1. In the existing Race Control Supabase SQL editor, review and run
   `supabase/broadcast-01-setup.sql`. It creates two new tables and their own
   RLS policies, grants, and heartbeat trigger. No existing race data,
   permissions, flag tables, or telemetry sources are changed.
2. Run `supabase/test-broadcast-permissions.sql`; it tests anonymised viewing,
   ordinary member denial, and approved admin use and rolls back changes.
   Do not run while a broadcast engine is connected. Stop if a check fails.
3. Review/merge the GitHub pull request and wait for the existing Pages job.
   The tile links to `dashboard/broadcast.html`; no Pages workflow changes
   are required.
4. Download and extract F7R Broadcast Studio V0.6. Start
   `START_F7R_CONNECTED.bat` and sign in with an existing flag-admin account
   when prompted in the terminal (password hidden, session held in memory).
   Keep the terminal running. The normal launcher remains entirely local.
5. Open Broadcast Studio on Race Control. Check in a private window that
   public viewing works with no account. Sign in as a normal member and
   confirm no controls. Sign in as a flag admin and issue a demo graphic
   visibility command; confirm it updates the local OBS output and preview.
6. Close the connected Windows process, then check the preview goes offline.

## Design and limits
- Program updates are simulated data, sent every ~1.5 seconds with
  interpolated browser maps and clocks. Demo graphics only, not gameplay.
- Ordinary visitors can read the published preview. Database RLS reuses the
  existing `flag_admins` membership check on each write and queue read.
  No service-role/secret key is bundled. The public publishable key is not
  a secret. All admins share the same single program feed; coordinate
  controls during a race.
- Remote commands are allowlisted with expected-game validation, lease
  checks, short expiry, and acknowledgement. No code execution, remote
  machine file access, controller binding, or real flag commands.
- Local layout editing, wheel/keyboard binds and custom PNG logos stay on
  the streaming computer. The public preview uses bundled PNG assets.
- The real flag status is a separate read-only view using existing access
  rules; it may require the normal Race Control login. Official signals and
  countdowns continue to be managed using existing Race Flags/Flag Control.
- Live F1/LMU telemetry, live game-camera selection, and verification on a
  Windows/OBS setup are the next development phase. Do not present demo data
  as real race data. The preview is not a video stream.
- Stop connected mode and use the local launcher to disable the feed.
  Revert the site PR if needed. Do not delete or change existing race tables.

## Development checks
`node --test tests/broadcast-preview.test.mjs` validates/render-tests both
game fixtures and rejects malformed data. Local Python and Node studio
tests also run. Database RLS test requires the actual project (or a staging
clone); it is supplied for review, not applied to production.
