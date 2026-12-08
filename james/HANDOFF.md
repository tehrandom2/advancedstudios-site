# Handoff: the owner's story page, "The Nightly Build" (wu-8ef111a8)

Written 2026-12-08 by the Fable worker `fable-story` for the desk (Winston), at the owner's close-out.

This file is the only thing committed on the branch `personal-story-fable`. Remove it before the branch is ever merged: main is the live site and every file there is served. This repository is public, so nothing from the interview is written here.

## State

A complete preview, not published and not committed.

- The page is the route `james/`: a late-night show in rehearsal with a bot host, an empty guest chair for the owner's digital twin, a scripted guide ("the Usher") over a reviewed answer list, a written story section, and a contact form ("the Stage Door").
- Supervisor review: Felix accepted every round, the last one "update 4b" on 2026-11-21. No work has been done since.
- The story holds three interview answers, all marked as drafts pending the owner's review. A fourth question was asked on 2026-11-21 and its answer never reached this worker.
- **The page files are untracked in the worktree on purpose.** The brief said no commits, and the page holds the owner's interview words, which he has not reviewed. They are:
  - `james/index.html`, sha256 `947bd0d7…7329bb`
  - `james/james.css`, sha256 `b278b96f…3a673f`
  - `james/james.js`, sha256 `4f740154…0d5202`
  - `data/james-kb.json`, sha256 `a686913c…991354`
- A copy of those four files, with full checksums, is in `~/charon-personal-story-fable-evidence/handoff/final-snapshot/`. If the worktree is removed, that copy is the work.
- The branch is based on `62a9f63`. Main has since moved to `f684cd6`. Main has no `james/` folder and no `data/james-kb.json`, so the page adds only new paths. A merge was not tried.
- The live front page does not link to this page.

## What is left

Nothing is in progress. Not done, none started:

- The rest of the interview. Part two of the story and most of the show's segments say "untold" or "not recorded". They fill in only from the owner's answers, relayed through the supervisor.
- The guest. No twin media exists in the worktree. The guest chair and every guest line are empty by rule until his approved wording or a recording arrives.
- The contact form sends nothing. It ends with an honest "not sent" message. Options for a backend are in `backend-options.md` in the evidence folder. None is chosen and nothing was created.
- The guide is scripted. No AI model is connected and no paid runtime was approved. The page says so.
- Checks not run: any real device or browser other than headless Chromium, audio (never played on this box), and the front-page suite and the keyboard walk, which were not re-run for the last two updates.
- The work unit wu-8ef111a8 is not closed.

## Waiting on the owner

- His review of the written story. It is a draft from his interview and quotes a few lines exactly as he typed them. The sign-off list is in `report.md` in the evidence folder, under the update 4 section.
- His answer to the fourth interview question, and the questions after it.
- Whether and when to publish, and under what name. The page uses his first name only.
- A backend for the contact form, if he wants messages to reach him.
- Whether the guide should become a real concierge with a model behind it. That costs money and needs his approval.
- The twin recording for the guest chair.
- One art choice flagged in the report: the home computer's screen changes colour in the drawing. It can become a steady screen on request.

## For whoever picks this up

- Worktree: `~/Projects/advancedstudios-site-story`. Evidence, briefs, reports and tools: `~/charon-personal-story-fable-evidence/`.
- Read first, in the evidence folder: `BRIEF.md` and the four `BRIEF-UPDATE-*.md` files (the rules), then `handoff/report.md`, `handoff/sources.md` (every sentence and quote mapped to its source) and `handoff/treatment.md` (the show's slots and their status).
- The rules that matter most: never invent biography; first person only with his exact words; quotes are exact text and attributed; the guest lines stay empty; third parties' names stay off the page; no private material, LAN addresses or interview transcripts on the page.
- Adding an answer touches the story section, the matching show segment and rundown row, `data/james-kb.json`, the page's sources list, `sources.md` and `treatment.md`.
- After any change, from the evidence folder's `tools/`:
  - `run-update-checks.sh <folder> [questions.json]` (accessibility, layout shift, show states at four widths, links, the guide test, frame rate)
  - `greps-update4.py <worktree> <first private note>`
  - `quote-check.py <worktree> <note 1> <note 2> <note 3> <BRIEF.md>`
  - then record the served-bytes checksums.
- The private interview notes are named in the brief updates. Do not copy their text, paths or names into the page, the evidence or any report.
- LAN preview: port 8814, pid 356984, serving the worktree. Still running at handoff. Stop it by that pid when it is no longer wanted; never with a name match.
- Do not touch the production checkout, the other worktrees, or the other preview servers.
