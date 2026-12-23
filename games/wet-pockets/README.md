# Wet Pockets, on CHANNEL 55 COMMUNITY ACCESS

The page at https://advancedstudios.net/games/wet-pockets/: one show, one tape, a programme schedule whose lines move the tape.

- `show.json` is the one data file: the media folder's name, the length, the picture shape, and the segments (title, start in seconds, listing line). The page reads nothing else. A segment with `"start": null` is not on this cut and is a plain link instead.
- `app.js` plays HLS: hls.js (the copy in `music-videos/vendor`) where MediaSource exists, the phone's own HLS where it does not (iPhone).
- `channel55_bug.png` and `channel55_ident_1440x1080.png` are the station's own art, used as they come. The bug is in the masthead; the card is the set's resting picture, the stand-by frame and the share image. Replacing a file swaps it everywhere. The station is exactly CHANNEL 55 COMMUNITY ACCESS and the number exactly 555-0155.
- The video is never in this repo. It lives in `~/Services/shows-media` on the studio box and is served from its own Cloudflare Pages project, `advancedstudios-shows`, at https://shows.advancedstudios.net.

## A new cut

1. In `show.json`: a new `media` name (a name is never reused), `duration`, `poster_at`, the segment starts, and `"standin": false`.
2. `games/wet-pockets/tools/wp-publish encode <file>` (one ffmpeg, under nice; it refuses if the length in `show.json` does not match the file or the picture is not the declared shape).
3. `games/wet-pockets/tools/wp-publish preview` and look at http://127.0.0.1:8840/games/wet-pockets/.
4. `games/wet-pockets/tools/wp-publish deploy`, then merge the page. A stand-in is refused.

`PW=<folder with playwright-core> node games/wet-pockets/tools/check-standby.mjs <page url>` checks that the set stands by when `app.js` or `show.json` does not arrive.

The deploy takes its Cloudflare token through `op run` from `~/Services/shows-media/deploy.env`. That file is local; no vault path belongs in this repo.
