# Library: unplayed by default, history from ABS sessions (slice 1 of 3)

Date: 2026-10-27. Status: draft for approval.

Part of a larger rework of the piclock bedside clock. Slice 2 (sound: speech
compressor, volume steppers) and slice 3 (information hierarchy, scenes in the
house panel) are separate designs and out of scope here.

## Intent

The clock plays podcasts from Audiobookshelf (ABS), which runs in Docker on the
same Pi. Flo listens at bedtime. Three problems, all in the episode list:

1. It is hard to see which episodes have been played.
2. Episodes cannot be deleted.
3. Nothing trims the library, and the SD card is 70% full.

Flo's answer is one idea: **the picker shows what is left to listen to, and
ABS remembers what has been listened to.** An episode that is deleted, or
finished, loses its file and leaves the default view, but the history of
listening to it stays and can be seen under "Show all". The history is ABS's own
listening sessions, not a store the clock invents.

Why now: the card has 4.1 GB free, the podcast takes 2.0 GB (26 episodes,
about 77 MB each), and the feed auto-downloads up to 3 new episodes an hour.

## Facts established (checked on the Pi, 2026-10-27)

- ABS 2.36.0 in Docker (container `audiobookshelf`, source in `/app/server`),
  one library, one podcast ("No Such Thing As A Fish", 26 episodes).
- Auto-download is on (hourly, up to 3 new per check). "Keep latest N"
  (`maxEpisodesToKeep`) is 0, meaning keep all.
- ABS holds progress for 13 episodes: 2 finished, 11 in progress. Of the 11,
  two are at 97.6% ("Little Fish: This Is A Song") and 99.3% ("Little Fish: Pope
  Guilty the First") and were never marked finished, consistent with the
  missed end-report below; the other nine are real partials (54.8%, 85.5%,
  88.2%, 84.0%, and five under 30%), the most recent touched on 26 Oct.
- The two already finished are "Little Fish: No Orifice Boy" (100%) and "No Such
  Thing As The Have An Ice Cream Bird" (100.2%).
- **Deleting an episode in ABS erases its progress but not its sessions.**
  `PodcastController.removeEpisode`
  (`DELETE /api/podcasts/:id/episode/:episodeId`, `?hard=1` also deletes the
  file; route confirmed in `/app/server/routers/ApiRouter.js`) removes the
  episode record, its playlist entries and its media-progress row. It never
  touches playback sessions, and `PlaybackSession` links to episodes with
  `constraints: false` (no foreign key, no cascade). Nothing prunes sessions by
  age; the only automatic removal is sessions of 3 seconds or less at startup.
  **Deletion survival of a session has not yet been tested.**
- **A session records** `displayTitle` (the episode title), `displayAuthor` (the
  show), `episodeId`, `libraryItemId`, `timeListening`, `currentTime`,
  `duration`, `date`, and the show's `mediaMetadata`. It has no feed guid.
- **Spike result (done 2026-10-27):** via the API a session can be opened
  (`POST /api/items/:id/play/:episodeId` with `forceDirectPlay`), synced
  (`POST /api/session/:id/sync` with `{currentTime, timeListened, duration}`)
  and closed (`POST /api/session/:id/close`). The session's audio URL is
  `/api/items/:id/file/:ino`, the same file the clock already proxies at
  `/api/stream/:itemId/:ino`, so streaming need not change. Syncing at the
  episode's existing position left its progress unchanged. A 5-second test
  session for "No Orifice Boy" (dated 2026-10-27, a real episode that was
  finished) now exists and is harmless; it will show in history as played.
  **Not yet tested:** whether a sync at a new position moves progress; whether a
  sync past the end sets `isFinished`.
- **Gate result (done 2026-10-27, Flo's go-ahead):** a hard delete of "No Orifice
  Boy" removed its file and its episode record, and its listening session
  **survived**. A session sync to `currentTime = duration` on "This Is A Song"
  (97.6%) set `isFinished: true` and `progress: 1` by itself, so the progress
  `PATCH` is only a backstop. Both episodes were real library data; "No
  Orifice Boy" is gone from the Pi.
- Before today the clock opened no sessions (ABS had 0), so there is no earlier
  listening history to recover.
- ABS's hourly check downloads only feed episodes newer than the newest local
  episode's publish date (`PodcastManager.runEpisodeCheck`). Deleting old
  episodes does not bring them back. Deleting the newest local episode lowers
  the cutoff and can bring it back at the next check.
- Today `/api/episodes` (server/index.ts) sets `startTime` to 0 for finished
  episodes and never sends `isFinished`.
- `usePlayer.onEnded` does not report progress, and `reportProgress` uses a
  literal `0.99`. The last 30-second report may be below that, so an episode
  that plays to the end may never be marked finished. **Unverified: confirm
  before relying on it.**
- `App.tsx` selects `episodes[0]` (newest) on load when nothing is selected,
  regardless of played state.
- `/api/episodes` already carries each episode's `id` and its library item id
  (`podcast.itemId`), which delete and sessions need.

## Goals

- The picker's default view shows only unplayed episodes that are on the device:
  new, and in progress.
- A "Show all" toggle adds the listening history: episodes that were listened to
  and have left the device, each marked played or stopped part-way.
- Delete removes the file from the device and keeps the listening history.
- An episode that stops at or beyond 97.5% is set to 100% (played) and gets the
  same cleanup: file removed, history kept, gone from the default view.
- An episode finished by any other ABS client (the phone) is cleaned up the same
  way.
- Old episodes are trimmed automatically by ABS at a high keep-count.
- The episode the clock selects on load is the one Flo most likely wants next.
- The picker is a hierarchy, podcast then episode (Flo, wave 3: "I want the
  podcasts to be in a hierarchy of podcast then episode"). It opens on the
  episode list of the selected episode's show, with a back arrow up to the
  podcast list; with nothing selected it opens on the podcast list.

## Non-goals

- No history for episodes that were never listened to. A new episode deleted
  unheard leaves no session, so it leaves no trace. (Flo asked to keep the
  *play* history.)
- No download from the history list, and no listing of feed episodes that were
  never on the device. A later slice can add it, matching on title since
  sessions carry no feed guid.
- No history store of the clock's own: no JSON file, no second source of truth.
- No phone-sync feature. ABS's own apps already share progress with the server.
  Reaching the Pi from outside the home network is setup (for example Tailscale),
  written up as notes, not built.
- ~~No grouping by show while there is only one show.~~ Reversed in wave 3:
  the picker groups by show (see Goals and "Picker levels").
- No changes to sound, volume, the clock face, or the house panel (slices 2, 3).

## Anti-goals (a failure even if it technically works)

- Deleting an episode by accident. No single-tap delete: a swipe reveals Delete,
  and only a tap on it deletes.
- Deleting a file while it is playing. Cleanup runs only after playback has
  stopped.
- Losing the listening history: the session must be synced to the final position
  and closed before the file is deleted.
- Any state that is only visible by reading small, faint text at 2am. The
  default view's new versus in progress must read from across a dark room.

## Constraints

From the repo's `CLAUDE.md`; follow them exactly.

- Views are presentational: all logic and `fetch()` in hooks.
- Everything pressable goes through `ui/Touchable`; everything symbolic through
  `ui/Icon` (solid silhouettes, no strokes, no emoji, no glyphs in strings).
- Every value comes from a token in `src/index.css`: no raw `vw` font sizes or
  one-off opacities. Add a token rather than inline a number.
- No borders; separation by gap and stacked fills.
- Inline `React.CSSProperties`; no CSS modules or Tailwind.
- The shared `Episode` type lives in `src/types.ts`. The server keeps a local
  mirror where needed, with a keep-in-sync comment.
- Search the codebase for an existing utility before adding one.
- The kiosk is touch-only, 1280x720. The deploy command is
  `npm run deploy -- <pi-ip>` and takes the Pi's IP as an argument.
- Run the project's build and typecheck after multi-file edits. Do not commit
  unless asked.

## Decided with Flo

- **Delete button** removes the file from the device and keeps the play
  history. The episode leaves the default ("unplayed") view and still appears,
  with its history, under "Show all".
- **The history is ABS's listening sessions.**
- **97.5% counts as done** (Flo's example figure, "e.g. 97.5%"). When playback
  stops at or beyond it, the episode is set to 100% (played) and cleaned up.
- **The selected episode can be deleted.**
- **Automatic trimming** is ABS's own "keep latest" setting at **32** for the
  podcast. No clock code is involved.
- **Delete is a hard delete** (file removed from disk).

## Decided by Claude (Flo can override)

- **The clock opens sessions.** On play, the server (called by the client, as
  for progress today) opens an ABS session for the episode with
  `forceDirectPlay`; the clock keeps streaming through its own
  `/api/stream` proxy. It syncs the session every 30 seconds while playing
  and closes it at a stop event. The existing progress `PATCH` stays exactly as
  it is: it still owns position and finished, so resume-from-position does not
  depend on how ABS treats session syncs. Sessions are additive, for history
  only. Pause and stop are the same event in the player today (`stop` pauses),
  as is a sleep-timer expiry: each closes the session, and the next play opens a
  new one, so no session stays open while paused.
- **States in the UI.** On-device: `new` (no progress) and `inProgress`. In
  history: `played` (a session for it reached the threshold) and `stopped`
  (listened to, but not to the threshold; shown with how far). History rows are
  built by grouping `/api/me/listening-sessions` by library item and episode,
  and leaving out any episode still on the device. The default view lists the
  first two; "Show all" lists all four.
- **"Show all" toggle.** In the sheet's title bar (an on/off icon and "All").
  Off each time the picker opens (component state, not stored). Rows are one
  list in either case.
- **Threshold.** One constant for 97.5%, used wherever the clock decides an
  episode is done, replacing the literal `0.99` in `usePlayer.reportProgress`.
  The periodic sync during playback sends position only and never finishes an
  episode. Only a stop event does, so a mid-playback report past 97.5% cannot
  make anything look finished.
- **Finish on stop.** When playback stops (sleep-timer expiry, the pause key,
  natural end, or switching to another episode) at or beyond the threshold, the
  player syncs the session at the end of the episode (`currentTime = duration`),
  closes it, ensures the episode is marked finished (a progress `PATCH` with
  `isFinished: true` if the sync does not do it), and cleanup runs: file
  deleted. The test is the **position at the moment of stop**, as Flo put it ("finishes
  more than x% of the way through"), so no extra state is tracked. It never runs
  during playback, and skip and seek do not trigger it themselves, but a stop
  after scrubbing past the threshold does finish the episode (see Risks). Below
  the threshold, stopping just syncs and closes as today.
- **One cleanup, two callers.** There is a single server-side cleanup function,
  safe to call twice for the same episode (the second call finds the episode
  already gone). The clock calls it at a stop event. A server sweep calls it
  for any episode ABS reports finished that the clock did not clean up, such as
  one finished on the phone. How the sweep is triggered (after a progress write,
  on a timer, or both) is left to the builder, but a GET must not delete. If a
  delete fails, log it, and retry no more often than the next scheduled sweep,
  never in a tight loop.
- **The sweep never touches what is playing.** The server knows the episode of
  its open session and skips it, counting a session as live only if it synced
  within the last 90 seconds, so a crash or power cut that leaves a session open
  cannot block cleanup for long. A phone marking the playing episode finished
  cannot delete the file under the player; it is cleaned up when playback
  stops.
- **The sweep deletes nothing until Flo says so.** It ships logging what it
  would delete. Flo switches deletion on (one setting) after reading the log.
  Finish-on-stop and the delete button are not gated.
- **History size.** The history list shows the 50 most recent listened episodes;
  older ones are silently left out.
- **First run.** The two episodes already at 100% ("No Orifice Boy", "Ice Cream
  Bird") will be cleaned up when the sweep is first switched on. "No Orifice Boy" has the
  spike's test session, so it shows in history as played; "Ice Cream Bird" has
  none and will leave no trace. The 97.6% and 99.3% episodes are not at 100%, so
  they stay visible as in progress until a stop event sets them to 100%, or Flo
  deletes them.
- **Delete interaction.** One delete control on every on-device row, including
  the currently selected episode. Deleting the selected one stops playback,
  syncs and closes its session and clears the audio source first, then selects
  the next episode by the default-selection rule below, without playing it.
  Swiping the row left reveals a Delete button behind it; one tap on that
  deletes (Flo's ruling, wave 2: the swipe is the deliberate step). One row open
  at a time; it closes on a press elsewhere, a swipe back, or after 4 s. Server
  endpoint proxies ABS, as `abs-progress` does; after a delete, the list
  refreshes.
- **Picker levels (wave 3).** Two levels in the one sheet. The podcast list
  (title "Podcasts") has a row per show in the podcast libraries
  (`GET /api/podcasts`: item id, title, cover, from the library-items list only),
  so a show with nothing on the device still lists, quieter, and can be opened
  for its history. Each row shows the cover, the title and how many unplayed
  episodes are on the device (and "in progress" if any is started). The selected
  episode's show comes first, lit with the play mark; the rest go by most recent
  activity (an episode's `lastUpdate` or a history entry's `listenedAt`), then
  title. The episode level's title bar is the back arrow, the show's title and
  the "All" toggle; its rows, history and swipe delete are as below, scoped to
  that show. Default selection on load stays global across shows.
- **Picker rows.** New: a dot. In progress: the existing progress bar. Played
  and stopped (only under "Show all"): visibly quieter than on-device rows,
  each with its own mark and its date, and no delete control (nothing to
  delete). The currently selected row needs a mark distinct from all of these
  (today it uses the check icon).
- **Default selection on load.** The in-progress episode with the most recent
  activity, if it was touched in the last 7 days; otherwise the oldest `new`
  episode; otherwise the newest overall. Needs ABS's `lastUpdate` added to the
  `/api/episodes` payload. (Guess: bedtime listening goes oldest to newest. Flo
  to confirm.)
- **If ABS re-downloads a deleted or played episode,** stop and bring it back
  to Flo rather than shipping a workaround.
- **Applying the keep-32 setting** is a one-time change to the podcast in ABS,
  done by Flo in the ABS UI or by Claude via the ABS API with Flo's go-ahead.
  Not part of the app code. It is per podcast: a second show will not inherit it.

## First step of the build

Before any picker work, test that a session survives a real delete. Delete
"No Orifice Boy" (finished, due for cleanup; needs Flo's go-ahead at that
point) and confirm its spike session is still in `/api/me/listening-sessions`.
Test in the same step that a sync past the end finishes an episode. If either
fails, stop and bring it back to Flo: the history design depends on both.

## Risks to check during the build

- Session survival is untested (see above) and is the foundation of the design.
- Re-download of the newest deleted or played episode (see Facts). Test early,
  by cleaning up the newest local episode and watching past the next hourly
  check.
- Finish-on-stop is destructive and a stop at 97.6% to rewind a line finishes
  and deletes the episode. So does scrubbing the progress bar to 98% and then
  stopping; the bar is a thin strip and easy to hit in the dark. Switching episodes counts as a stop, so a mis-tap in
  the picker on a 97.5%+ episode would finish and delete it. The session records
  the listening, but the file cannot be recovered until a download slice exists.
- The episode also leaves the phone's list, because phone and clock share the
  server. Copies already downloaded on the phone remain. Marking an episode
  played on the phone deletes it from the Pi.
- Keep-32 trims by publish date, oldest first, and does not touch sessions, so
  history for trimmed episodes remains.
- Listening sessions pile up (one per play and stop, plus any from the phone).
  The history list needs paging or a cap when read.
- Whether the Pi's ABS backups are switched on is unknown; the sessions live in
  ABS's database on the SD card, so they are only as safe as ABS's own data.

## Left to the builder

- Exact visual treatment of the four states and the revealed Delete, within the tokens
  and the no-stroke rule. Add tokens, and icons, if needed.
- How cleanup notices finished episodes (see above).
- How session endpoints are exposed by the server, and whether
  `/api/episodes` carries history or a separate endpoint does.
- Whether to group by show: decided in wave 3, it groups (see "Picker levels").
- Hook and endpoint names, following the existing conventions.
