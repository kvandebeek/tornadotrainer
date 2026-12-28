# Epic 6 — Played versus tab

17 points. The overlay shows pitch and timing feedback as you play. A separate local comparison flags places where the reference tab deserves another listen.

The detector can identify a pitch without knowing which string you played. The overlay can suggest a fret on the expected string and must label that suggestion as an inference.

---

## US-22 — The tool knows which notes the tab expects · 2 pts

*As a guitarist, I want the solo turned into a list of expected notes, so that my playing has something to be compared with.*

Builds on the note extraction written for `tools/tab-diff` (US-02).

**Acceptance**
- Emit one target per expected attack on the chosen track, in US-11 playback order. Store occurrence, start tick, duration, allowed pitches, string, fret and written bar. A repeat creates fresh targets.
- Carry the recommended finger from US-04 as display metadata for each position. The detector cannot identify which finger was used. A change to this recommendation must leave the match and score unchanged.
- Merge ties and unpicked slide destinations into their originating gesture. Rests and ties carried into the range create no new attack. A new pick or distinct legato note creates a target.
- Preserve the ordered pitch points of bends, pre-bends, releases and slides. Dead notes and harmonics are timing-only targets.
- Simultaneous pitches form one target. Accept either pitch of a double stop and count the group once in the denominator.

| ID | Work packet | Pts |
|---|---|---|
| US-22.1 | Extract targets from alphaTab and associate the local fingering guidance, checking the reference revision before applying it. | 1 |
| US-22.2 | Exercise original fixtures for ties across a boundary, repeats, rests, timing-only attacks, slide destinations, release points and grouped double stops. Assert exact counts and ticks. | 1 |

---

## US-23 — Each note I play is matched to the tab · 3 pts

*As a guitarist, I want each expected note marked hit, wrong or missed, so that mistakes are identified precisely.*

**Rules**
- Use corrected onset time. The window radius is half the closest gap to another target in elapsed time, capped at 80 ms by default. Use the cap for an isolated target. Clip to the pass. Include the left edge and exclude the right, so an exact shared midpoint goes to the later attack.
- An attack ID can satisfy one target and a target can consume one attack. Prefer a matching pitch, then the smallest absolute timing error, then the earlier onset. A timing-only target needs an attack. A held pitch update cannot satisfy a repeated note.
- A matching attack is a **hit** with signed timing error, subject to US-26. If only incompatible attacks arrive, mark the closest **wrong** and record its pitch if known. A failed gesture also counts as one wrong target.
- An empty window is **missed** once the detector has processed audio through the end of the window, including any time needed for calibration and attack confirmation.
- Each remaining distinct attack within the pass is an **extra**, including a second pick in an occupied window. Ignore duplicate messages for the same ID.
- Close a loop iteration using its own events before publishing its score. Use separate state for the next iteration. A manual seek abandons the current attempt.

| ID | Work packet | Pts |
|---|---|---|
| US-23.1 | Matcher as a pure, incremental function: expected list plus a stream of played notes in, a result per expected note and a list of extras out. | 2 |
| US-23.2 | Test perfect, wrong, missed, extra, timing-only and early/late results. Include exact window edges, a shared midpoint, repeated pitches, competing candidates, duplicate IDs, delayed wrap events and seeks. | 1 |

---

## US-24 — I see my playing on the tab as I play · 3 pts

*As a guitarist, I want the tab to colour each note as I play it, so that I see mistakes the moment they happen.*

**Acceptance**
- Use green for hits, red for wrong, grey for missed. Pair colour with distinct marks. Keep pending targets distinguishable until their windows or gestures close.
- Show the detected note for a wrong pitch. If it is reachable on the expected string, also show the possible fret. Hide the suggestion if the tuning or string is unknown.
- Extras appear as small marks between notes.
- Clear marks on a new attempt. Recompute positions after layout changes, zoom and resize. Check alignment on the first and last visible rows while playing at full speed.

| ID | Work packet | Pts |
|---|---|---|
| US-24.1 | Overlay layer on top of the rendered tab, positioned from alphaTab's note bounds, so that colouring does not re-render the score. Hit, wrong and missed states. | 2 |
| US-24.2 | Label wrong pitches, inferred frets and extras. Test open string, last fret, out-of-range pitch and missing tuning. | 1 |

---

## US-25 — I see whether I was early or late · 1 pt

*As a guitarist, I want timing shown per note, so that I can tell rushing from dragging.*

**Acceptance**
- For each hit, show corrected onset minus expected onset in milliseconds. Use a left tick for early, right for late and a centred mark inside the on-time threshold. The threshold affects display only.

| ID | Work packet | Pts |
|---|---|---|
| US-25.1 | Draw timing marks and expose the on-time threshold. Test both signs, zero and the exact threshold at two tempos. | 1 |

---

## US-26 — My bends are judged on pitch · 2 pts

*As a guitarist, I want to know whether my bends reach the target, so that I learn Friedman's wide bends in tune.*

**Acceptance**
- Compare US-20 pitch updates with the gesture in US-22. A bend, hold and release belong to the same attack. Require the written starting pitch for a pre-bend and the return pitch for a release.
- Each required settled pitch must be within ±30 cents of its target by default, in order. A fleeting crossing is insufficient. Report the first failing point as flat, sharp or incomplete. Close a gesture at its written end, the next attack or the pass boundary, whichever comes first.
- Check the destination of an unpicked slide without spending a second attack. Never reuse pitch updates from a previous gesture or loop.

| ID | Work packet | Pts |
|---|---|---|
| US-26.1 | Implement ordered gesture checks. Test in-tune and ±30 cent bends, 50 cents flat or sharp, a missed release, a pre-bend, slide, re-pick and stale update after reset. | 1 |
| US-26.2 | Indicate flat, sharp and incomplete gestures in the overlay. | 1 |

---

## US-27 — Detector and matcher agree end to end · 3 pts

*As the developer, I want one test through the whole chain, so that a change on either side cannot silently break the judging.*

**Acceptance**
- At 60 % and 100 %, compare fresh native output from a long original monophonic stress test with independently specified attacks. Match one-to-one within the US-23 window and require the right pitch. Recall (correct ÷ expected) and precision (correct ÷ detected) must each reach 95 %. Report counts at both speeds.
- Separately, run the US-09 fixture’s fresh output and reviewed reference events through the matcher. Require all targets hit and no extras at both speeds. Changing one ordinary attack’s pitch must produce exactly one wrong result. Updating the reference requires an explicit review.

| ID | Work packet | Pts |
|---|---|---|
| US-27.1 | Test helper in C++: render a list of notes to audio with a Karplus-Strong plucked string, at a given tempo. | 1 |
| US-27.2 | Catch2 renders deterministic audio for both speeds. Compare current events with `fixtures/lick.events.json` and pass the new outputs to vitest. Never overwrite the reference during a test. | 1 |
| US-27.3 | Run both sets through the matcher and assert per-target results, including the single-pitch mutation. Preserve the same input for US-37. | 1 |

---

## US-28 — The tab is re-checked by the detector · 3 pts

*As a guitarist, I want the software to compare the tab with the isolated lead guitar, so that mistakes my ear missed in the fastest runs are found.*

This checks the local reference from epic 1 against supplied audio. A guitar stem can include multiple guitars and separation artefacts. Treat flags as listening prompts.

**Acceptance**
- Use a supplied isolated stem or extract the guitar from the supplied recording with [Logic Stem Splitter](https://support.apple.com/guide/logicpro/lgcp61bae908/mac) on supported Apple silicon. Keep the stem local. If isolation is unavailable, leave this check pending.
- Apply the alignment from US-15. Check for drift at the start, middle and end before comparing. `tools/tab-check <tab> <stem.wav>` reports matches, pitch differences, missing attacks and uncertain detections per bar.
- Listen to each flag. Record a supported correction, an artefact or an unresolved question in `content/TAB-NOTES.md`. Never apply detector findings automatically.
- If the working file changed, preserve `tab-v1`, save `content/versions/tab-v2/` with its new fingerprint and rerun the affected checks.

| ID | Work packet | Pts |
|---|---|---|
| US-28.1 | Prepare a local guitar stem in `content/stems/` and verify its alignment. | 1 |
| US-28.2 | `tools/tab-check`: detector events from the stem, run through the matcher against the tab's expected notes, reported per bar. vitest on the fixture: a tab with one deliberately wrong note is reported at the right bar. | 1 |
| US-28.3 | Review flags by ear and record remaining uncertainty. Save a new local reference only if the tab changed. | 1 |
