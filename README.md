# Tornado Trainer

A guitar practice tool for working up to a solo at full speed. Practise in Logic Pro or Chrome. Follow the tab and fretboard, check the suggested finger, and see pitch and timing feedback as you play. The long-term goal is learning the solo from *Tornado of Souls*. Bring your own score. The included four-bar exercise is original.

![Installed Audio Unit showing a full bend, the ring finger on fret 10 and the next index finger on fret 8](docs/editor.png)

*The installed editor in a local Audio Unit test host. The input is a 440 Hz test signal.*

## Try it

**Logic Pro** — From a Mac with [the build prerequisites](docs/build.md), run `make install`, `make validate` and `make verify-audio`. Insert **Audio FX → Audio Units → KVDB Audio → Tornado Trainer** before your pedals and amp sim. During playback or input monitoring the editor follows the host clock. See [Logic setup and checks](docs/logic-setup.md).

**Browser** — Run `make web` and open the local address it prints in Chrome. Under **Guitar & sound**, enable the click or play a local tab. **Start input** enables scoring. Monitoring starts muted. See [browser setup](docs/browser-setup.md).

**Open tab** accepts local Guitar Pro, MusicXML and alphaTex files with a fretted six-string part. Use the track selector for multitrack scores. The current and next finger come from written guidance. Unknown fingerings are labelled. The maple neck uses the fixed-bridge RG652AHMFX as a visual reference.

## Practice and scoring

Set the full range under **Practice settings**, then practise one bar or the whole passage. Stop on a note and use **Finger at cursor** to record a checked choice. The [practice guide](docs/practice.md) covers timing calibration, judging, progress and local history.

![Chrome scoring a synthetic performance of the original exercise](docs/live.png)

[See a completed pass and the breakdown by bar](docs/pass.png). The examples use synthetic input.

## Current limits

The cursor follows the first voice of the selected six-string guitar staff. Detection is monophonic. Overlapping notes, fast legato and closely spaced re-picks can produce incorrect feedback. The installed AU tracked Logic’s Speed Only at −30% on a constant-tempo project. Real dry guitar takes, headphone latency, cabinet listening and the song-specific reference review remain open.

## Development

- [Verification log](docs/verification.md) covers correctness, stability, timing and host checks.
- [Build, tests and local tab comparison](docs/build.md) — `make build` and `make test` work without private content.
- [Workplan and story index](workplan/README.md) and [progress tracker](work-progress.html) — open the tracker locally in a browser.
- [Design studies](design/README.md) — the earlier interactive mockups include simulated scoring and sound controls.
- [Related projects](workplan/related-projects.md) — GitHub examples and the decisions they informed.

This repository is public. Keep personal scores, recordings, exports and listening notes in the ignored `content/` folder.
