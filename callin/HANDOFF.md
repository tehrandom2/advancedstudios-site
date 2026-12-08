# Call in: handoff (wu-5f337e83), 2026-12-08

## State
- Live on advancedstudios.net, on the home page and /music-videos/.
  - #9 is 8324d8b. #10 is 89ce7f0: a failed robot check shows a line instead of throwing.
- Worker `advancedstudios-callin`, version fb93b1cd, route media.advancedstudios.net/callin.
  - The Turnstile widget is "advancedstudios call in": managed mode, site key 0x4AAAAAAGWgiMe4mmxsUpXc. Its secret is the Worker's TURNSTILE_SECRET.
  - The daily cap is 200.
- The deploy token is the game-feed token (op://Secrets/cf game-feed); it now covers Turnstile and Workers AI.
- Desk reader: `~/Services/music-videos-media/callins`, with list, `--play`, `--done`, `--notify --post` and `--stats`. Winston runs the `callins-notify.timer` unit.
- At handoff the store reads "no calls in the store".

## Left
- The owner's real-phone call, which is the only live end-to-end call.
  - Turnstile refuses headless Chromium (error 600010), so the fleet can't make one. Don't disguise the browser.
  - Winston runs `--play` and `--done` himself. Measure the saved file before `--done`: ebur128 loudness and true peak, plus a hash compare with the store. `--done` deletes the KV value AND ~/callins/<id>.mp3.
- After that call closes, clear ~/.cache/studio-smoke/callin/. It holds the evidence and report.md, and was kept until then on Flynn's word.

## Waiting on the owner
- The phone call above, on iOS Safari or Android Chrome. Nothing else.

## Notes
- Re-stamp after any change: `python3 callin/stamp.py`.
- Tests: `cd callin/worker && node --import ./test/register.mjs --test test/`.
- Deploy: through `op run`. Never put the token on argv. The secret goes to `wrangler secret put` on stdin. See README.md.
- Use fake mic devices in every browser test (Winston's rule).
