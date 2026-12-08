# Handoff: music videos page redesign (wu-c0267e64)

Written 2026-12-08 by Sebastian (Fable worker) for the desk (Winston), at the owner's close-out.
This file lives on the branch `handoff/music-videos-fable` only. It is not on main, because main is the live site and every file there is served.

## State

Done and live at https://advancedstudios.net/music-videos/.

- PR #6 (squash `fb61d08`): the redesign, "the wall". Both channels are slabs on the first screen; every video is a clickable poster tile; videos with a flashing warning never play or preview until the viewer presses play.
- PR #7 (squash `a9d0120`): `index.html` loads `app.js?v=<hash>` so a new page never runs a cached old script.
- The desk checked all six completion criteria and marked them met. The plain live URL rendered clean at 1440 and 390 with no console errors.
- Automated checks: 58 of 58 pass (`~/mv-fable-handoff/checks-run.txt`).

## What is left

Nothing owed. Open items, none started:

- The work unit wu-c0267e64 is not closed. The tool refuses because the unit was opened as "winston" and the desk pane is known as "frontdesk". That is desk bookkeeping.
- Not checked: real Safari, a real iPhone, Firefox, reduced-motion screenshots, audio (never played on this box).
- Page weight: posters are 1280x720 but shown as small tiles (first screen 2.25 MB, posters 2.07 MB). A thumbnail from mv-publish would cut that. The media side was out of scope.
- The Cloudflare cache for the page was never purged (no credential in the agent session); it expired on its own. The versioned script tag makes this moot for app.js.

## Waiting on the owner

- His reaction to the live page. Any changes he asks for are new work.
- Nothing else.

## For whoever picks this up

- Source: `music-videos/index.html`, `music-videos/app.js`, `music-videos/README.md` (see "Changing the page").
- When app.js changes, refresh the hash in the same commit:
  `sed -i "s|app.js?v=[0-9a-f]*|app.js?v=$(sha256sum music-videos/app.js | cut -c1-10)|" music-videos/index.html`
- Checks: `node --check music-videos/app.js`, then `~/mv-fable-handoff/tools/check.mjs` with `MV_TMP` set to a scratch folder, headless and muted.
- After a merge, check the plain live URL (no cache-busting query) for console errors; the edge caches each file for 10 minutes.
- Evidence and report: `~/mv-fable-handoff/` (`report.md`, before/after/live screenshots, tools).
- LAN preview: port 8834, pid in `~/mv-fable-handoff/preview.pid` (1441510), serving the worktree `advancedstudios-site-mv-fable`. Still running at handoff; stop it by that pid when no longer wanted.
- Do not touch `~/Services/music-videos-media/`, the videos, or the take-down Worker.
