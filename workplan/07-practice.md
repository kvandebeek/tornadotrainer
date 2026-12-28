# Epic 7 — Practising up to full speed

8 points. Ends with scored passes, a practice log, a tempo ladder that tells you when to speed up, and a clear signal that the goal is reached: the whole solo, at full tempo, clean.

You set tempo and loop in Logic. The plugin measures, remembers and recommends.

---

## US-29 — I get a result after every pass · 2 pts

*As a guitarist, I want a summary each time I finish the solo or a looped section, so that I know how that attempt went and where it went wrong.*

**Acceptance**
- A pass is one run of the playhead from the start to the end of the cycle range (or of the solo range when cycle is off), while playing. A run that stops or jumps partway is not a pass.
- The summary shows accuracy (hits ÷ expected notes), counts of wrong, missed and extra notes, the tempo percentage, and a strip with one cell per bar coloured by error count.

| ID | Work packet | Pts |
|---|---|---|
| US-29.1 | Pass detection and pass result as pure functions. vitest: a full pass, an aborted pass, a pass over a cycle range, accuracy and per-bar counts. | 1 |
| US-29.2 | Summary panel with the per-bar strip, shown after each pass and replaced by the next one. | 1 |

---

## US-30 — My practice is remembered · 2 pts

*As a guitarist, I want every pass logged, so that I can see progress over days and weeks.*

**Acceptance**
- Each pass is appended to `~/Library/Application Support/TornadoTrainer/log.json`: date and time, bar range, tempo percentage, accuracy, clean or not.
- The log survives closing Logic and is independent of the Logic project.
- A history view shows, per bar range, the best clean tempo and recent passes.

| ID | Work packet | Pts |
|---|---|---|
| US-30.1 | Read and append the log through the bridge (file access in C++). vitest for the log record format and for reading a log with an unknown field. | 1 |
| US-30.2 | History view: ranges practised, best clean tempo for each, and the last passes with accuracy. | 1 |

---

## US-31 — The tool tells me when to raise the tempo · 2 pts

*As a guitarist, I want a tempo ladder, so that I speed up only when a tempo is really under my fingers.*

**Rules**
- A pass is **clean** when accuracy is at or above the clean threshold and there are no missed notes. The threshold defaults to 100 % and is lowered only by the detector error rate measured in US-21.
- Tempo steps are 5 % of the original tempo, from 50 % to 100 %.
- A step is cleared by three clean passes in a row at or above that tempo.
- The next target is the lowest step not yet cleared.

| ID | Work packet | Pts |
|---|---|---|
| US-31.1 | Clean-pass and ladder rules as pure functions over the log. vitest: two clean passes then a failed one does not clear the step; three in a row does; a pass at a higher tempo clears the lower steps too. | 1 |
| US-31.2 | Ladder display for the whole solo and for the current loop range: cleared steps, and "Next target: 85 % (… BPM)". | 1 |

---

## US-32 — I know when I have reached the goal · 1 pt

*As a guitarist, I want an unmistakable signal when I play the whole solo clean at full speed, so that I know I am done.*

**Acceptance**
- Three clean passes in a row of the whole solo range at 100 % tempo or more mark the solo as mastered. The date is stored in the log and shown in the UI.

| ID | Work packet | Pts |
|---|---|---|
| US-32.1 | Goal state derived from the ladder for the full solo range, a "Mastered" banner with the date. vitest for the goal rule. | 1 |

---

## US-33 — The tab is comfortable to read from playing distance · 1 pt

*As a guitarist, I want a large, resizable tab, so that I can read it with a guitar in my hands.*

**Acceptance**
- The plugin window is resizable and remembers its size.
- A zoom setting scales the tab; it is remembered.

| ID | Work packet | Pts |
|---|---|---|
| US-33.1 | Resizable editor with persisted size, and a persisted zoom setting passed to alphaTab's scale. | 1 |
