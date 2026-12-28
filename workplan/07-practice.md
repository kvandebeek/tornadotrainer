# Epic 7 — Practising up to full speed

10 points. Ends with scored passes, a practice log, a tempo ladder that tells you when to speed up, and a clear signal that the goal is reached: the whole solo, at full tempo, clean.

You set tempo and loop in Logic. The plugin measures, remembers and recommends.

---

## US-29 — I get a result after every pass · 2 pts

*As a guitarist, I want a summary each time I finish the solo or a looped section, so that I know how that attempt went and where it went wrong.*

**Acceptance**
- A pass covers the entire selected solo or its intersection with the active cycle, from inclusive start to exclusive end. Ignore count-in and pre-roll. An empty range or one with no targets is unscored. Starting halfway through, stopping early, seeking, changing the range or losing the input device or clock cancels the attempt.
- At the end or wrap, wait for the detector to finish the outgoing audio. Finalise once per pass ID. A late message from the previous pass must never mark a note in the next one.
- Show target accuracy (hits ÷ targets), wrong, missed and extra counts, timing-only and grouped targets, and per-bar errors. Count each attack once. For example, ten hits out of ten plus one extra show 100 % target accuracy and a failed clean check.
- Credit the lowest sustained speed across the pass. Compute the ratio over each continuous tempo segment using US-14, excluding stops and wraps. A pass at 80 % then 100 % earns at most 80 %. When the host follows a reference tempo change proportionally, the percentage stays constant.

| ID | Work packet | Pts |
|---|---|---|
| US-29.1 | Implement pass detection and summary calculation. Test complete and partial cycles, a seek, a disconnected device, silent bars, an exact boundary attack, delayed events, duplicate wrap notifications and a mid-pass slowdown. Check counts and credited speed. | 1 |
| US-29.2 | Show one result per pass with per-bar counts and the reason a pass was unscored or failed. Highlight the bar with most errors, breaking ties in playback order. | 1 |

---

## US-30 — My practice is remembered · 2 pts

*As a guitarist, I want every pass logged, so that I can see progress over days and weeks.*

**Acceptance**
- Save one summary per completed, scored pass to `~/Library/Application Support/TornadoTrainer/log.json`. Include schema version, pass ID, timestamp, tab fingerprint, track, playback range including repeat occurrence, scoring settings, credited speed, counts, accuracy and clean status. Keep raw audio and score bytes out of the log.
- The log survives closing Logic. Duplicate notifications for a pass are harmless. If saving fails, keep the in-memory result and warn the player. Preserve existing data if a record or file cannot be read.
- Show recent attempts and best clean speed for this tab revision, track, range and scoring settings. A renamed identical file keeps its history. A changed tab starts separate history without deleting earlier results.

| ID | Work packet | Pts |
|---|---|---|
| US-30.1 | Read and write versioned log entries through the bridge. Test duplicate IDs, equal scores on different passes, unknown fields, malformed data and failed writes. | 1 |
| US-30.2 | Display history by revision, part and range. Verify isolation of equal bar numbers across files, tracks and repeat occurrences. | 1 |

---

## US-31 — The tool tells me when to raise the tempo · 2 pts

*As a guitarist, I want a tempo ladder, so that I speed up only when a tempo is really under my fingers.*

**Rules**
- A scored pass is **clean** only when every target is hit within its timing window, all required gestures pass and there are zero extras. Detector error estimates from US-21 are shown separately.
- Steps run from 50 % through 100 % in five percentage point increments. Judge the unrounded credited speed.
- Clear a step after three consecutive clean scored passes at or above that step for the same history group. A failure or slower pass resets the streak for that step. Aborted attempts and other groups contribute nothing. Cleared steps stay cleared.
- Recommend the lowest uncleared step and show progress towards it. Never change Logic’s tempo. At the top step show completion.

| ID | Work packet | Pts |
|---|---|---|
| US-31.1 | Derive step progress from the log. Test two clean passes followed by a failure, an extra on an otherwise perfect pass, a slower third pass, mixed ranges and three faster passes clearing all eligible steps. | 1 |
| US-31.2 | Show cleared steps, current streak and next target for the full solo and the selected loop. Derive target BPM from the reference at the cursor. | 1 |

---

## US-32 — I know when I have reached the goal · 1 pt

*As a guitarist, I want an unmistakable signal when I play the whole solo clean at full speed, so that I know I am done.*

**Acceptance**
- Show “Mastered” only for three consecutive qualifying passes over the full saved solo range at 100 % or above under US-31. A shorter loop never counts. Display the first qualifying date from the log after reopening the project.

| ID | Work packet | Pts |
|---|---|---|
| US-32.1 | Show the mastery banner and date. Test the full-range ladder, three perfect short loops, 99.9 % rounded for display, an extra attack, a new tab revision and the first mastery date after reload. | 1 |

---

## US-33 — I can read the tab and see which finger to use · 3 pts

*As a guitarist, I want to see the current position and the next finger at playing distance, so I can prepare a shift without stopping.*

**Acceptance**
- The plugin window is resizable and remembers its size.
- Remember zoom. Check at playing distance that cursor, timing marks, loop shading and error marks remain aligned after resizing and zooming in Logic and the mock UI. Repeat the check in US-38.
- Show a switchable six-string neck below the tab. Match the fixed-bridge Ibanez RG reference in the [design preview](../design/README.md). Place the current cue at the written string and fret, with a different mark for the next position. Keep the two in sync on seek, loop wrap and zoom.
- Show the suggested finger number and name on a hand diagram. Keep the recommendation visible when the neck is hidden. For an open string show “Open”. For missing guidance show “Unknown” and clear the previous highlight. Never treat a recommended finger as a detected one.

| ID | Work packet | Pts |
|---|---|---|
| US-33.1 | Resizable editor with persisted size, and a persisted zoom setting passed to alphaTab's scale. | 1 |
| US-33.2 | Draw the fretboard and hand cues from US-04 and US-22. Test the same fret with different finger choices, open and unknown positions, a shift to the 24th fret and the start of the next loop. | 2 |
