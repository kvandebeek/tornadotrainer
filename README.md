# Tornado Trainer

A guitar practice tool for working up to a solo at full speed. This first build follows Logic Pro’s transport, shows guitar tablature and fretting suggestions, and reads the pitch of a dry guitar signal. The long-term goal is learning the solo from *Tornado of Souls*. Bring your own score. The included four-bar exercise is original.

![Installed Audio Unit showing a full bend, the ring finger on fret 10 and the next index finger on fret 8](docs/editor.png)

*The installed editor in a local Audio Unit test host. The input is a 440 Hz test signal.*

## Try it

**Logic Pro** — From a Mac with [the build prerequisites](docs/build.md), run `make install`, `make validate` and `make verify-audio`. Insert **Audio FX → Audio Units → KVDB Audio → Tornado Trainer** before your pedals and amp sim. During playback or input monitoring the editor follows the host clock. See [Logic setup and checks](docs/logic-setup.md).

**Browser** — Run `make web` and open the local address it prints. Press Space to start the silent practice clock. Click a note, choose a loop or adjust the tempo. The browser build has no guitar input or playback audio yet.

**Open tab** accepts local Guitar Pro, MusicXML and alphaTex files with a fretted six-string part. Use the track selector for multitrack scores. The current and next finger come from written guidance. Unknown fingerings are labelled. The maple neck uses the fixed-bridge RG652AHMFX as a visual reference.

## Current limits

The cursor follows the first voice of the selected guitar staff. Imported scores, zoom and downbeat alignment last for the current editor session. The AU shows live pitch and cents. Attack matching, pass scores, practice history, browser sound and the song-specific reference review are still planned.

## Development

- [Build, tests and local tab comparison](docs/build.md) — `make build` and `make test` work without private content.
- [Workplan and story index](workplan/README.md) and [progress tracker](work-progress.html) — open the tracker locally in a browser.
- [Design studies](design/README.md) — the earlier interactive mockups include simulated scoring and sound controls.
- [Related projects](workplan/related-projects.md) — GitHub examples and the decisions they informed.

This repository is public. Keep personal scores, recordings, exports and listening notes in the ignored `content/` folder.
