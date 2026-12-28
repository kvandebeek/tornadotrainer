# Epic 6 — Played versus tab

17 points. Ends with every note of the solo lighting up on the tab as right, wrong, missed, early or late while you play, and with the tab itself re-checked by the detector.

Pitch detection gives a pitch, not a string and fret. A played note is right when its pitch and time match the expected note. A wrong note is drawn on the expected string at the fret that gives the pitch you played.

---

## US-22 — The tool knows which notes the tab expects · 2 pts

*As a guitarist, I want the solo turned into a list of expected notes, so that my playing has something to be compared with.*

Builds on the note extraction written for `tools/tab-diff` (US-02).

**Acceptance**
- For the chosen track and bar range: one entry per note with tick, length, pitch, string, fret and bar.
- Tied notes are one entry. Rests produce nothing.
- Bends carry their target pitch (the highest bend point). Dead notes and harmonics are marked "timing only".
- Notes at the same tick (double stops) form one target.

| ID | Work packet | Pts |
|---|---|---|
| US-22.1 | Extract the expected-note list from alphaTab's score model. | 1 |
| US-22.2 | vitest on the fixture lick: note count, pitches, tie merged, bend target, double stop grouped. | 1 |

---

## US-23 — Each note I play is matched to the tab · 3 pts

*As a guitarist, I want each expected note marked hit, wrong or missed, so that mistakes are identified precisely.*

**Rules**
- A played note may match an expected note only inside that note's timing window. Default window: half the gap to the nearest neighbouring expected note, capped at 80 ms at the current tempo. Configurable.
- Within the window, a played note with the expected pitch is a **hit**, with its timing error.
- A played note with another pitch, when no better match exists, is a **wrong note**, and the played pitch is kept.
- An expected note whose window closes with no match is **missed**.
- A played note that matches nothing is an **extra**.
- A double stop is hit when any of its pitches is played.
- A cycle wrap or a playhead jump starts a new attempt.

| ID | Work packet | Pts |
|---|---|---|
| US-23.1 | Matcher as a pure, incremental function: expected list plus a stream of played notes in, a result per expected note and a list of extras out. | 2 |
| US-23.2 | vitest: a perfect pass, one wrong pitch, one missed note, one extra, early and late hits, a note outside every window, reset on cycle wrap. | 1 |

---

## US-24 — I see my playing on the tab as I play · 3 pts

*As a guitarist, I want the tab to colour each note as I play it, so that I see mistakes the moment they happen.*

**Acceptance**
- Hit notes turn green, wrong notes red, missed notes grey, as the cursor passes.
- A wrong note shows what was played: the fret on the expected string that gives the played pitch, or the note name if that pitch is not reachable on that string.
- Extras appear as small marks between notes.
- Colours clear when a new attempt starts. No visible lag in the cursor at full speed.

| ID | Work packet | Pts |
|---|---|---|
| US-24.1 | Overlay layer on top of the rendered tab, positioned from alphaTab's note bounds, so that colouring does not re-render the score. Hit, wrong and missed states. | 2 |
| US-24.2 | "What I played" label on wrong notes, and marks for extras. vitest for the pitch-to-fret label. | 1 |

---

## US-25 — I see whether I was early or late · 1 pt

*As a guitarist, I want timing shown per note, so that I can tell rushing from dragging.*

**Acceptance**
- Each hit note has a small tick to the left (early) or right (late), sized by the error. Errors under a threshold show as on time.

| ID | Work packet | Pts |
|---|---|---|
| US-25.1 | Early/late tick in the overlay, with an "on time" threshold setting. | 1 |

---

## US-26 — My bends are judged on pitch · 2 pts

*As a guitarist, I want to know whether my bends reach the target, so that I learn Friedman's wide bends in tune.*

**Acceptance**
- For an expected bend, glide events between the fretted pitch and the target belong to that note; they are not wrong notes or extras.
- The bend is a hit when the highest settled pitch is within ±30 cents of the target (configurable). Otherwise it is marked flat or sharp.
- For an expected slide, the glide's settled pitch matches the note slid to.

| ID | Work packet | Pts |
|---|---|---|
| US-26.1 | Bend and slide rules in the matcher. vitest: bend in tune, bend 50 cents flat, bend sharp, slide to the next note. | 1 |
| US-26.2 | Flat or sharp arrow on bend notes in the overlay. | 1 |

---

## US-27 — Detector and matcher agree end to end · 3 pts

*As the developer, I want one test through the whole chain, so that a change on either side cannot silently break the judging.*

**Acceptance**
- The fixture lick, rendered to audio by a simple plucked-string synth in test code, goes through the detector and segmenter and comes out as the expected notes: at least 95 % found, at least 95 % of events correct, at 60 % and at 100 % tempo. Adjust the thresholds once real behaviour is known.
- The same events, saved as a golden file, give a clean pass in the matcher. A copy with one changed note gives exactly one wrong note.

| ID | Work packet | Pts |
|---|---|---|
| US-27.1 | Test helper in C++: render a list of notes to audio with a Karplus-Strong plucked string, at a given tempo. | 1 |
| US-27.2 | Catch2: synth audio of the fixture through detector and segmenter, checked against the expected notes at both tempos. Write the events to `fixtures/lick.events.json`. | 1 |
| US-27.3 | vitest: the golden events through the matcher give a clean pass; the mutated copy gives one wrong note. | 1 |

---

## US-28 — The tab is re-checked by the detector · 3 pts

*As a guitarist, I want the software to compare the tab with the isolated lead guitar, so that mistakes my ear missed in the fastest runs are found.*

This is the fourth check on the tab from epic 1. The lead stem still contains some rhythm guitar and artefacts, so the report is a list of places to listen again. It is not proof on its own.

**Acceptance**
- The lead guitar of the solo section is isolated with Logic's Stem Splitter (guitar stem, or "other" if no guitar stem is offered) and exported.
- `tools/tab-check <tab> <stem.wav>` prints, per bar: notes confirmed, notes where the detected pitch differs, notes not heard.
- Every flagged note is resolved: the tab is corrected, or the flag is recorded as a detector artefact in `content/TAB-NOTES.md`.
- If anything changed, the tab is tagged `tab-v2`.

| ID | Work packet | Pts |
|---|---|---|
| US-28.1 | Isolate the solo's lead guitar with Stem Splitter and export it to `content/stems/` (git-ignored). | 1 |
| US-28.2 | `tools/tab-check`: detector events from the stem, run through the matcher against the tab's expected notes, reported per bar. vitest on the fixture: a tab with one deliberately wrong note is reported at the right bar. | 1 |
| US-28.3 | Listen again to each flagged note at slow speed and resolve it. Log the outcome and tag `tab-v2` if the tab changed. | 1 |
